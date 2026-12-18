import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth/permissions";
import { query } from "@/lib/db/pool";
import { findDirectFaqAnswer, searchInternalKnowledgeBase } from "@/lib/assistant/knowledge-base";
import { answerCacheKey, getCachedAnswer, setCachedAnswer } from "@/lib/assistant/answer-cache";
import {
  getAssistantScopeStats,
  getPersonalOutOfficeList,
  getPersonalOvertimeStats,
  hasAggregateScope,
  OVERTIME_RULE_NOTE,
} from "@/lib/assistant/scope-stats";
import {
  insertChatLog,
  orderModelsByHealth,
  type ModelAttempt,
} from "@/lib/assistant/chat-log";
import { enabledModels, getAiSettings } from "@/lib/assistant/ai-settings";
import { resolveBaseUrl, type FailureReason, type ModelFailure } from "@/lib/assistant/gemini-client";
import { raceModels } from "@/lib/assistant/model-race";
import { buildSystemPrompt } from "@/lib/assistant/system-prompt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  messages: z.array(z.object({
    role: z.enum(["user", "assistant"]),
    content: z.string().trim().min(1).max(2000),
  })).min(1).max(8),
});

const statusLabels: Record<string, string> = {
  PENDING: "Chờ duyệt",
  APPROVED_BY_LEAD: "Chờ Giám đốc duyệt",
  WAITING_FOR_DOC: "Chờ nộp giấy đã ký",
  COMPLETED: "Đã hoàn tất",
  REJECTED: "Đã từ chối",
  CANCELLED: "Đã hủy",
};

/** Tổng thời gian tối đa cho cả chuỗi model (giữ dưới giới hạn chờ của trình duyệt/proxy). */
const TOTAL_BUDGET_MS = 55_000;

type FailureSummary = { code: string; message: string; status: number };

/**
 * Câu trả lời gửi về dạng NDJSON (mỗi dòng 1 sự kiện) để chữ hiện dần:
 * {"type":"delta","text":"..."} … rồi {"type":"done","logId":"..."} hoặc {"type":"error","error":"..."}.
 * Lỗi xảy ra trước khi bắt đầu stream (đăng nhập, dữ liệu sai, thiếu cấu hình) vẫn trả JSON {error} như cũ.
 */
type StreamEvent = { type: "delta"; text: string } | { type: "done"; logId: string | null } | { type: "error"; error: string };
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
    return { code: "not_found", status: 502, message: "Không tìm thấy model AI đã cấu hình. Báo quản trị viên kiểm tra AI_MODEL/AI_FALLBACK_MODELS." };
  }
  if (all("empty")) {
    return { code: "empty", status: 502, message: "Gemini chưa tạo được nội dung trả lời. Hãy gửi lại câu hỏi ngắn gọn hơn." };
  }
  return { code: failures.length ? "all_failed" : "no_time", status: 503, message: `Các model AI đều đang quá tải (đã thử ${failures.length} model). Vui lòng thử lại sau ít phút.` };
}

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Phiên đăng nhập hết hạn." }, { status: 401 });

  const startedAt = Date.now();
  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Tin nhắn không hợp lệ (tối đa 2.000 ký tự)." }, { status: 400 });
  }

  const userMessages = parsed.data.messages.filter((message) => message.role === "user");
  const latestQuestion = userMessages[userMessages.length - 1]?.content || "";
  const attempts: ModelAttempt[] = [];
  let prepareMs: number | null = null;
  let aiMs: number | null = null;

  /** Ghi nhật ký lỗi rồi trả lỗi cho người dùng. */
  async function fail(code: string, message: string, status: number) {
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
    });
    return NextResponse.json({ error: message }, { status });
  }

  /** Trả 1 câu trả lời có sẵn (FAQ/đã lưu) qua cùng định dạng stream để giao diện xử lý một kiểu. */
  async function respondInstant(answer: string, model: string) {
    const logId = await insertChatLog({
      userId: user!.id,
      userRoles: user!.roles,
      question: latestQuestion,
      answer,
      status: "ok",
      model,
      attempts: [{ model, ok: true, ms: 0 }],
      prepareMs: Date.now() - startedAt,
      aiMs: 0,
      totalMs: Date.now() - startedAt,
    });
    return streamResponse(async (send) => {
      send({ type: "delta", text: answer });
      send({ type: "done", logId });
    });
  }

  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) {
    return fail("not_configured", "Trợ lý chưa được cấu hình. Hãy thiết lập AI_API_KEY, AI_MODEL và AI_BASE_URL trên máy chủ.", 503);
  }

  // Câu hỏi đầu tiên trùng gần như nguyên văn FAQ của vai trò → trả ngay, không cần tải dữ liệu hay gọi AI.
  if (parsed.data.messages.length === 1) {
    const faq = await findDirectFaqAnswer(latestQuestion, user.roles).catch(() => null);
    if (faq) return respondInstant(faq.answer, "faq");
  }

  let stage = "load_user_data";
  try {
    const year = new Date().getFullYear();
    const [entitlementResult, requestsResult, usageResult, scopeStats, personalOvertime, personalOutOffice] = await Promise.all([
      query<{ entitled_days: string }>(
        `SELECT entitled_days::text FROM leave_entitlements WHERE user_id = $1 AND leave_year = $2 LIMIT 1`,
        [user.id, year],
      ),
      query<{ start_date: string; end_date: string; duration_days: string; status: string }>(
        `SELECT TO_CHAR(start_date, 'DD/MM/YYYY') AS start_date,
                TO_CHAR(end_date, 'DD/MM/YYYY') AS end_date,
                duration_days::text, status
           FROM leave_requests
          WHERE employee_id = $1
            AND start_date >= make_date($2, 1, 1)
            AND end_date < make_date($2 + 1, 1, 1)
          ORDER BY created_at DESC
          LIMIT 10`,
        [user.id, year],
      ),
      query<{ used_or_reserved_days: string }>(
        `SELECT COALESCE(SUM(duration_days) FILTER (
                  WHERE status IN ('PENDING', 'APPROVED_BY_LEAD', 'WAITING_FOR_DOC', 'COMPLETED')
                ), 0)::text AS used_or_reserved_days
           FROM leave_requests
          WHERE employee_id = $1
            AND start_date >= make_date($2, 1, 1)
            AND end_date < make_date($2 + 1, 1, 1)`,
        [user.id, year],
      ),
      getAssistantScopeStats(user, statusLabels),
      getPersonalOvertimeStats(user.id),
      // Người có số liệu tổng hợp đã thấy đơn của mình trong danh sách tuần; chỉ tải riêng cho người chỉ xem cá nhân.
      hasAggregateScope(user) ? Promise.resolve(null) : getPersonalOutOfficeList(user.id),
    ]);

    const requests = requestsResult.rows.map((item) => ({
      ...item,
      status_label: statusLabels[item.status] || item.status,
    }));
    const reserved = Number(usageResult.rows[0]?.used_or_reserved_days || 0);
    const entitlement = entitlementResult.rows[0]?.entitled_days;
    const context = {
      user: { full_name: user.full_name, role: user.role, roles: user.roles },
      year,
      leave_entitlement_days: entitlement === undefined ? null : Number(entitlement),
      used_or_reserved_leave_days_for_requests_fully_within_year: Number(reserved.toFixed(1)),
      estimated_remaining_days: entitlement === undefined ? null : Number((Number(entitlement) - reserved).toFixed(1)),
      note: "Phần tổng hợp ngày sử dụng chỉ bao gồm các đơn có toàn bộ khoảng ngày nằm trong năm hiện tại; đơn bắc qua năm không được cộng để tránh tính sai. Các đơn đang chờ được tính là đã giữ chỗ.",
      recent_personal_leave_requests: requests,
      personal_overtime_and_late_return: personalOvertime,
      ...(personalOutOffice ? {
        personal_out_office_this_month: personalOutOffice.entries,
        personal_out_office_this_month_truncated: personalOutOffice.truncated,
      } : {}),
      overtime_note: OVERTIME_RULE_NOTE,
    };

    stage = "load_knowledge_base";
    const retrievalQuestion = latestQuestion.trim().split(/\s+/).length <= 5
      ? userMessages.slice(-3).map((message) => message.content).join(" ")
      : latestQuestion;
    const knowledgeBase = await searchInternalKnowledgeBase(
      retrievalQuestion,
      user.roles,
    );
    const systemPrompt = buildSystemPrompt({ knowledgeBase, context, scopeStats });
    const baseUrl = resolveBaseUrl();
    const settings = await getAiSettings();
    // Model vừa hết lượt/quá tải được đẩy xuống cuối để không mất thời gian chờ lỗi lặp lại.
    const models = orderModelsByHealth(enabledModels(settings));
    const chatMessages = [
      { role: "system", content: systemPrompt },
      ...parsed.data.messages.map((message) => ({ role: message.role, content: message.content })),
    ];
    const cacheKey = answerCacheKey({ knowledgeBase, context, scopeStats, messages: parsed.data.messages });
    const cached = getCachedAnswer(cacheKey);
    if (cached) return respondInstant(cached.answer, "cache");

    stage = "call_gemini";
    prepareMs = Date.now() - startedAt;

    return streamResponse(async (send) => {
      try {
        const race = await raceModels({
          models,
          baseUrl,
          apiKey,
          messages: chatMessages,
          reasoningEffort: settings.reasoningEffort,
          perModelTimeoutMs: settings.perModelTimeoutMs,
          hedgeDelayMs: settings.hedgeDelayMs,
          totalBudgetMs: TOTAL_BUDGET_MS,
          onDelta: (text) => send({ type: "delta", text }),
        });
        attempts.push(...race.attempts);
        aiMs = race.aiMs;
        const failures = race.failures;
        if (race.ok) {
          if (failures.length > 0) console.warn("[Assistant] Answered by fallback model", { model: race.model, skipped: failures.map((f) => `${f.model}:${f.reason}`) });
          setCachedAnswer(cacheKey, race.answer, race.model);
          const logId = await insertChatLog({
            userId: user.id,
            userRoles: user.roles,
            question: latestQuestion,
            answer: race.answer,
            status: "ok",
            model: race.model,
            attempts,
            prepareMs,
            aiMs,
            totalMs: Date.now() - startedAt,
            promptTokens: race.usage.promptTokens,
            completionTokens: race.usage.completionTokens,
          });
          send({ type: "done", logId });
          return;
        }
        const summary = describeFailure(failures);
        await fail(summary.code, summary.message, summary.status);
        send({ type: "error", error: summary.message });
      } catch (error) {
        console.error("[Assistant] Stream failed", { errorName: error instanceof Error ? error.name : "unknown" });
        const message = "Không kết nối được Gemini lúc này. Vui lòng thử lại sau.";
        await fail("network", message, 502);
        send({ type: "error", error: message });
      }
    });
  } catch (error) {
    const errorName = error instanceof Error ? error.name : "unknown";
    console.error("[Assistant] Request failed", { stage, errorName });
    if (errorName === "AbortError") {
      return fail("timeout", "Gemini phản hồi quá lâu. Thử lại sau ít phút hoặc rút gọn câu hỏi.", 504);
    }
    if (stage === "load_user_data") {
      return fail("load_user_data", "Không truy vấn được dữ liệu ứng dụng lúc này. Vui lòng thử lại.", 503);
    }
    if (stage === "load_knowledge_base") {
      return fail("load_knowledge_base", "Không đọc được tài liệu hướng dẫn của trợ lý. Vui lòng báo quản trị viên.", 500);
    }
    return fail("network", "Không kết nối được Gemini lúc này. Vui lòng thử lại sau.", 502);
  }
}
