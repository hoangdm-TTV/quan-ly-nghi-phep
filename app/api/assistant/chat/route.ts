import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/permissions";
import { buildDocumentContext, findDirectFaqAnswer } from "@/lib/assistant/knowledge-base";
import {
  countQuestionsToday,
  insertChatLog,
  orderModelsByHealth,
  releaseInFlight,
  takeRateLimit,
  tryAcquireInFlight,
  type ModelAttempt,
} from "@/lib/assistant/chat-log";
import { assistantModelChain, dailyLimitFor, getAiSettings } from "@/lib/assistant/ai-settings";
import type { FailureReason, ModelFailure } from "@/lib/assistant/gemini-client";
import { runAgent, type Content } from "@/lib/assistant/gemini-agent";
import { hasWiderScope, SOURCE_LABEL, sourcesFor, vnToday } from "@/lib/assistant/catalog";
import { runTool, toolDeclaration, type ToolArgs, type ToolCallLog } from "@/lib/assistant/tools";
import { buildSystemPrompt, questionNotes } from "@/lib/assistant/system-prompt";
import { getApproverContext } from "@/lib/assistant/approvers";
import { buildMySnapshot } from "@/lib/assistant/my-snapshot";
import { buildPeriodDigest } from "@/lib/assistant/period-digest";
import { detectPeriods, isShortFollowUp, mentionsSelf } from "@/lib/assistant/understand";
import { guardMutationRequest } from "@/lib/http/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Lịch sử chat do trình duyệt giữ; máy chủ chỉ gửi AI 16 tin gần nhất. */
const MAX_HISTORY = 16;

const requestSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(2000),
  })).min(1).max(40),
});

/** Tổng thời gian tối đa cho cả vòng gọi hàm (giữa các vòng có sự kiện "tool" nên kết nối không bị coi là treo). */
const TOTAL_BUDGET_MS = 75_000;

/**
 * Câu trả lời gửi về dạng NDJSON (mỗi dòng 1 sự kiện):
 *   {"type":"tool","labels":["Đơn nghỉ phép"]}  — đang tra dữ liệu
 *   {"type":"delta","text":"..."}                — chữ trả lời hiện dần
 *   {"type":"reset"}                             — xoá phần chữ đã hiện (model lỗi giữa chừng, đổi model)
 *   {"type":"done","logId":"...","sources":[...]} hoặc {"type":"error","error":"..."}
 * Lỗi trước khi bắt đầu stream (đăng nhập, dữ liệu sai, thiếu cấu hình, hết lượt) trả JSON {error}.
 */
type StreamEvent =
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "tool"; labels: string[] }
  | { type: "done"; logId: string | null; sources: string[] }
  | { type: "error"; error: string };
const encoder = new TextEncoder();

function streamResponse(run: (send: (event: StreamEvent) => void) => Promise<void>) {
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: StreamEvent) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          // Người dùng đã đóng cửa sổ chat: vẫn chạy nốt để ghi nhật ký.
        }
      };
      try {
        await run(send);
      } finally {
        try { controller.close(); } catch { /* đã đóng */ }
      }
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-store, no-transform",
      "X-Accel-Buffering": "no", // nginx: không gom stream
    },
  });
}

/** Khoá so sánh tham số gọi công cụ, không phụ thuộc thứ tự trường. */
function stableKey(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableKey).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${key}:${stableKey((value as Record<string, unknown>)[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

type FailureSummary = { code: string; message: string; status: number };

function describeFailure(failures: ModelFailure[]): FailureSummary {
  const reasons = new Set(failures.map((failure) => failure.reason));
  const all = (reason: FailureReason) => failures.length > 0 && failures.every((failure) => failure.reason === reason);
  if (reasons.has("auth")) {
    return { code: "auth", status: 502, message: "Gemini từ chối API key. Kiểm tra key và quyền truy cập trong Google AI Studio." };
  }
  if (all("rate_limit")) {
    return { code: "rate_limit", status: 429, message: "Đã chạm giới hạn lượt gọi Gemini. Chờ một chút rồi gửi lại; nếu lặp lại, kiểm tra Rate Limit/Usage trong Google AI Studio." };
  }
  if (all("timeout")) {
    return { code: "timeout", status: 504, message: "Gemini phản hồi quá lâu. Thử lại sau ít phút hoặc rút gọn câu hỏi." };
  }
  if (all("not_found")) {
    return { code: "not_found", status: 502, message: "Không tìm thấy model AI đã cấu hình. Báo quản trị viên kiểm tra danh sách model." };
  }
  if (all("empty")) {
    return { code: "empty", status: 502, message: "Trợ lý chưa tạo được câu trả lời. Hãy gửi lại câu hỏi ngắn gọn hơn." };
  }
  return { code: failures.length ? "all_failed" : "no_time", status: 503, message: `Các model AI đều đang quá tải (đã thử ${failures.length} lượt). Vui lòng thử lại sau ít phút.` };
}

export async function POST(request: Request) {
  // 40 tin × 2.000 ký tự (tiếng Việt ~3 byte/ký tự) + JSON ≈ 250 KB.
  const guard = await guardMutationRequest(request, { maxBytes: 400 * 1024 });
  if ("response" in guard) return guard.response;
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Phiên đăng nhập hết hạn." }, { status: 401 });

  const startedAt = Date.now();
  const parsed = requestSchema.safeParse(guard.body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Tin nhắn không hợp lệ (tối đa 2.000 ký tự)." }, { status: 400 });
  }

  const history = parsed.data.messages.slice(-MAX_HISTORY);
  // Gemini cần lượt đầu là của người dùng.
  while (history.length && history[0].role !== "user") history.shift();
  const previousQuestion = history.filter((message) => message.role === "user").slice(-2, -1)[0]?.content;
  const latestQuestion = history.filter((message) => message.role === "user").pop()?.content || "";
  if (!latestQuestion || history[history.length - 1].role !== "user") {
    return NextResponse.json({ error: "Tin nhắn cuối phải là câu hỏi." }, { status: 400 });
  }

  const attempts: ModelAttempt[] = [];
  let prepareMs: number | null = null;
  let aiMs: number | null = null;

  /** Ghi nhật ký lỗi rồi trả lỗi cho người dùng. */
  async function fail(code: string, message: string, status: number, extra: { toolCalls?: ToolCallLog[]; rounds?: number } = {}) {
    await insertChatLog({
      userId: user!.id,
      userRoles: user!.roles,
      question: latestQuestion,
      status: "error",
      errorCode: code,
      errorMessage: message,
      attempts,
      prepareMs,
      aiMs,
      totalMs: Date.now() - startedAt,
      ...extra,
    });
    return NextResponse.json({ error: message }, { status });
  }

  // 1. Kiểm tra trước: có khoá AI? đang bật? còn lượt?
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return fail("not_configured", "Trợ lý chưa được cấu hình. Hãy thiết lập AI_API_KEY trên máy chủ.", 503);
  }
  // Chạy song song các truy vấn chuẩn bị (trước đây chạy lần lượt).
  const approversPromise = getApproverContext(user).catch(() => null);
  const countPromise = countQuestionsToday(user.id).catch(() => null);
  const settings = await getAiSettings();
  if (!settings.enabled) {
    return NextResponse.json({ error: "Trợ lý AI đang tạm tắt. Vui lòng quay lại sau." }, { status: 503 });
  }
  if (!takeRateLimit(user.id)) {
    return NextResponse.json({ error: "Bạn hỏi hơi nhanh. Chờ khoảng 1 phút rồi hỏi tiếp nhé." }, { status: 429 });
  }

  // Câu hỏi đầu tiên trùng gần như nguyên văn FAQ của vai trò → trả ngay, không gọi AI, không tính lượt.
  if (history.length === 1) {
    const faq = await findDirectFaqAnswer(latestQuestion, user.roles).catch(() => null);
    if (faq) {
      const logId = await insertChatLog({
        userId: user.id,
        userRoles: user.roles,
        question: latestQuestion,
        answer: faq.answer,
        status: "ok",
        model: "faq",
        attempts: [{ model: "faq", ok: true, ms: 0 }],
        prepareMs: Date.now() - startedAt,
        aiMs: 0,
        totalMs: Date.now() - startedAt,
      });
      return streamResponse(async (send) => {
        send({ type: "delta", text: faq.answer });
        send({ type: "done", logId, sources: ["Câu hỏi thường gặp"] });
      });
    }
  }

  const limit = dailyLimitFor(settings, user.roles);
  if (limit !== null) {
    const usedToday = await countPromise;
    if (usedToday === null) {
      return NextResponse.json({ error: "Chưa kiểm tra được hạn mức câu hỏi. Vui lòng thử lại sau." }, { status: 503 });
    }
    if (usedToday >= limit) {
      return NextResponse.json({ error: `Bạn đã dùng hết ${limit} câu hỏi hôm nay. Hạn mức được đặt lại vào 0 giờ.` }, { status: 429 });
    }
  }
  if (!tryAcquireInFlight(user.id)) {
    return NextResponse.json({ error: "Câu hỏi trước vẫn đang được trả lời. Chờ xong rồi hỏi tiếp nhé." }, { status: 429 });
  }
  let handedToStream = false;
  try {

  // 2. Ghép lời dặn: quy tắc + tài liệu (cố định) → nguồn theo quyền → người hỏi + mốc ngày.
  const sources = sourcesFor(user, settings.disabledSources);
  // Lấy sẵn mọi thứ câu hỏi có thể cần (mỗi phần lỗi thì bỏ qua, AI vẫn tự tra được) → đa số câu trả lời chỉ 1 vòng AI.
  const optional = <T,>(name: string, promise: Promise<T>) => promise.catch((error) => {
    console.error("[Assistant] Prefetch failed", { name, message: error instanceof Error ? error.message : "unknown" });
    return null;
  });
  const [snapshot, digest, documents, approvers] = await Promise.all([
    optional("snapshot", buildMySnapshot(user, sources)),
    optional("digest", buildPeriodDigest(user, sources, detectPeriods(latestQuestion, vnToday(), previousQuestion), mentionsSelf(latestQuestion), latestQuestion)),
    sources.some((source) => source.key === "tai_lieu")
      ? optional("documents", buildDocumentContext(latestQuestion, user.roles, isShortFollowUp(latestQuestion) ? previousQuestion : undefined))
      : null,
    approversPromise,
  ]);
  const systemPrompt = buildSystemPrompt({
    user,
    sources,
    extraInstructions: settings.extraInstructions,
    approvers,
    snapshot,
    digest: digest?.text,
    documents,
    notes: questionNotes(latestQuestion, { wideScope: hasWiderScope(user), hasDigest: Boolean(digest), hasApprovers: Boolean(approvers) }),
  });
  const tool = toolDeclaration(sources);
  const models = orderModelsByHealth(assistantModelChain(settings));
  const contents: Content[] = history.map((message) => ({
    role: message.role === "assistant" ? "model" : "user",
    parts: [{ text: message.content }],
  }));
  prepareMs = Date.now() - startedAt;

  const answerWithAi = async (send: (event: StreamEvent) => void) => {
    // Phần tra sẵn cũng vào nhật ký để Admin đối chiếu được số liệu, nhưng không hiện "Đã tra" cho người dùng.
    const toolCalls: ToolCallLog[] = [...(digest?.calls ?? [])];
    const previousResults = new Map<string, Record<string, unknown>>();
    const aiStartedAt = Date.now();
    try {
      // 3. Vòng gọi hàm: mỗi lần tra chạy bằng chính quyền người hỏi.
      const result = await runAgent({
        apiKey,
        models,
        systemPrompt,
        contents,
        tool,
        maxRounds: settings.maxRounds,
        reasoningEffort: settings.reasoningEffort,
        perModelTimeoutMs: settings.perModelTimeoutMs,
        hedgeDelayMs: settings.hedgeDelayMs,
        totalBudgetMs: TOTAL_BUDGET_MS,
        execute: async (call) => {
          // Gọi lại y hệt lần trước (model nghi ngờ kết quả) → trả lại kết quả cũ, nhắc dùng luôn để trả lời.
          const key = stableKey(call.args);
          const seen = previousResults.get(key);
          if (seen) return { ...seen, _ghi_chu: "Đã tra y hệt ở trên, kết quả chính xác. Dùng kết quả này để trả lời ngay." };
          const { result: output, log } = await runTool(user, sources, call.args as ToolArgs);
          toolCalls.push(log);
          if (log.ok) previousResults.set(key, output);
          return output;
        },
        emit: (event) => {
          if (event.type === "tool") {
            const labels = event.calls.map((call) => SOURCE_LABEL[String(call.args.nguon)] ?? "dữ liệu");
            send({ type: "tool", labels: Array.from(new Set(labels)) });
          } else {
            send(event);
          }
        },
      });
      attempts.push(...result.attempts);
      aiMs = Date.now() - aiStartedAt;
      const usedLabels = Array.from(new Set(toolCalls.filter((call) => call.ok && !call.args.tra_san).map((call) => SOURCE_LABEL[call.source] ?? call.source)));

      if (result.ok) {
        // 5. Nhật ký: câu hỏi, câu trả lời, từng lần tra, token.
        const logId = await insertChatLog({
          userId: user.id,
          userRoles: user.roles,
          question: latestQuestion,
          answer: result.answer,
          status: "ok",
          model: result.model,
          attempts,
          prepareMs,
          aiMs,
          totalMs: Date.now() - startedAt,
          promptTokens: result.usage.promptTokens,
          completionTokens: result.usage.completionTokens,
          thinkingTokens: result.usage.thinkingTokens,
          cachedTokens: result.usage.cachedTokens,
          toolCalls,
          rounds: result.rounds,
        });
        send({ type: "done", logId, sources: usedLabels });
        return;
      }
      const summary = describeFailure(result.failures);
      await fail(summary.code, summary.message, summary.status, { toolCalls, rounds: result.rounds });
      send({ type: "error", error: summary.message });
    } catch (error) {
      console.error("[Assistant] Stream failed", { message: error instanceof Error ? error.message : "unknown" });
      const message = "Không kết nối được Gemini lúc này. Vui lòng thử lại sau.";
      aiMs = Date.now() - aiStartedAt;
      await fail("network", message, 502, { toolCalls });
      send({ type: "error", error: message });
    }
  };

  handedToStream = true;
  return streamResponse(async (send) => {
    try {
      await answerWithAi(send);
    } finally {
      releaseInFlight(user.id);
    }
  });
  } finally {
    // Lỗi trước khi bắt đầu stream: trả chỗ ngay (stream tự trả chỗ khi chạy xong).
    if (!handedToStream) releaseInFlight(user.id);
  }
}
