import { markModelFailure, markModelSuccess, type ModelAttempt } from "@/lib/assistant/chat-log";
import type { FailureReason, ModelFailure } from "@/lib/assistant/gemini-client";

/**
 * Vòng gọi hàm với Gemini qua REST gốc (generativelanguage v1beta, không dùng SDK):
 *   gửi Gemini → trả chữ? xong : chạy các lần gọi hàm song song → gửi kết quả lại → vòng tiếp.
 * Vòng cuối ép trả lời bằng số liệu đã có (functionCallingConfig mode NONE).
 * Mỗi vòng thử lần lượt các model; model lỗi trước khi ra chữ → model sau; lỗi giữa chừng → "reset" rồi model sau.
 */

export const GEMINI_NATIVE_BASE = "https://generativelanguage.googleapis.com/v1beta";
/** Gemini 3 kiểm tra thoughtSignature của lượt gọi hàm; phần do model KHÁC tạo ra thì dùng giá trị bỏ qua kiểm tra. */
const SKIP_SIGNATURE = "skip_thought_signature_validator";
const MIN_ATTEMPT_MS = 4_000;
const MAX_CALLS_PER_ROUND = 8;

export type Part = {
  text?: string;
  thought?: boolean;
  thoughtSignature?: string;
  functionCall?: { id?: string; name: string; args?: Record<string, unknown> };
  functionResponse?: { id?: string; name: string; response: Record<string, unknown> };
};
export type Content = { role: "user" | "model"; parts: Part[]; /** model đã tạo nội dung này (không gửi lên API). */ by?: string };

export type AgentEvent =
  | { type: "delta"; text: string }
  | { type: "reset" }
  | { type: "tool"; calls: Array<{ name: string; args: Record<string, unknown> }> };

export type AgentUsage = { promptTokens: number; completionTokens: number; thinkingTokens: number; cachedTokens: number };

export type AgentResult =
  | { ok: true; answer: string; model: string; rounds: number; usage: AgentUsage; attempts: ModelAttempt[] }
  | { ok: false; failures: ModelFailure[]; rounds: number; usage: AgentUsage; attempts: ModelAttempt[] };

export type ToolExecutor = (call: { name: string; args: Record<string, unknown> }) => Promise<Record<string, unknown>>;

export function resolveNativeBase(): string {
  const configured = process.env.AI_BASE_URL?.trim();
  if (configured && configured.includes("generativelanguage.googleapis.com")) {
    return configured.replace(/\/openai\/?$/, "").replace(/\/$/, "");
  }
  return GEMINI_NATIVE_BASE;
}

function reasonFromStatus(status: number): FailureReason {
  if (status >= 500) return "overloaded";
  if (status === 429) return "rate_limit";
  if (status === 404 || status === 400) return "not_found";
  if (status === 401 || status === 403) return "auth";
  return "other";
}

/** Model không nhận thinkingConfig đã cài → lần sau không gửi. */
const modelsWithoutThinking = new Set<string>();

function thinkingConfig(model: string, effort: string): Record<string, unknown> | null {
  // "none" = không gửi thinkingConfig (để model tự quyết) — khi đo, đặt mức thấp không làm bản lite nhanh hơn.
  if (effort === "none" || modelsWithoutThinking.has(model)) return null;
  if (/gemini-(2\.5|2\.0|1\.)/.test(model)) {
    const budget: Record<string, number> = { minimal: 0, low: 512, medium: 2048, high: 8192 };
    return budget[effort] === undefined ? null : { thinkingBudget: budget[effort] };
  }
  return { thinkingLevel: effort };
}

/** Bỏ trường nội bộ; chữ ký suy nghĩ của model khác thay bằng giá trị bỏ qua kiểm tra. */
function contentsFor(model: string, contents: Content[]) {
  return contents.map(({ role, parts, by }) => ({
    role,
    parts: parts.map((part) => {
      if (!by || by === model || !part.thoughtSignature) return part;
      const { thoughtSignature: _signature, ...rest } = part;
      return rest.functionCall ? { ...rest, thoughtSignature: SKIP_SIGNATURE } : rest;
    }),
  }));
}

type StreamOutcome =
  | { ok: true; parts: Part[]; usage: AgentUsage; textSent: boolean }
  | (ModelFailure & { textSent: boolean });

async function streamOnce(params: {
  base: string;
  apiKey: string;
  model: string;
  body: Record<string, unknown>;
  firstChunkTimeoutMs: number;
  deadline: number;
  onText: (text: string) => void;
}): Promise<StreamOutcome> {
  const { model } = params;
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), params.firstChunkTimeoutMs);
  let textSent = false;
  try {
    const response = await fetch(`${params.base}/models/${encodeURIComponent(model)}:streamGenerateContent?alt=sse`, {
      method: "POST",
      headers: { "x-goog-api-key": params.apiKey, "Content-Type": "application/json" },
      body: JSON.stringify(params.body),
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok || !response.body) {
      const raw = await response.text().catch(() => "");
      return { ok: false, model, reason: reasonFromStatus(response.status), status: response.status, detail: extractError(raw), textSent };
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let gotChunk = false;
    const parts: Part[] = [];
    let usage: AgentUsage = { promptTokens: 0, completionTokens: 0, thinkingTokens: 0, cachedTokens: 0 };
    let finishReason = "";
    let blockReason = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!gotChunk) {
        gotChunk = true;
        // Đã có phản hồi: phần còn lại được chạy tới hạn chót tổng.
        clearTimeout(timer);
        timer = setTimeout(() => controller.abort(), Math.max(1_000, params.deadline - Date.now()));
      }
      buffer += decoder.decode(value, { stream: true });
      let newline: number;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line.startsWith("data:")) continue;
        let event: any;
        try {
          event = JSON.parse(line.slice(5).trim());
        } catch {
          continue;
        }
        const candidate = event?.candidates?.[0];
        for (const part of (candidate?.content?.parts ?? []) as Part[]) {
          if (part.thought) continue; // tóm tắt suy nghĩ (không bật) — không hiện cho người dùng
          const last = parts[parts.length - 1];
          if (part.text !== undefined && !part.functionCall && last && last.text !== undefined && !last.functionCall && !last.thoughtSignature) {
            last.text += part.text;
            if (part.thoughtSignature) last.thoughtSignature = part.thoughtSignature;
          } else {
            parts.push({ ...part });
          }
          if (part.text) {
            textSent = true;
            params.onText(part.text);
          }
        }
        if (candidate?.finishReason) finishReason = candidate.finishReason;
        if (event?.promptFeedback?.blockReason) blockReason = event.promptFeedback.blockReason;
        const meta = event?.usageMetadata;
        if (meta) {
          usage = {
            promptTokens: meta.promptTokenCount ?? 0,
            completionTokens: meta.candidatesTokenCount ?? 0,
            thinkingTokens: meta.thoughtsTokenCount ?? 0,
            cachedTokens: meta.cachedContentTokenCount ?? 0,
          };
        }
      }
    }
    const hasCall = parts.some((part) => part.functionCall);
    const hasText = parts.some((part) => part.text?.trim());
    if (!hasCall && !hasText) {
      return { ok: false, model, reason: "empty", detail: blockReason || finishReason || "no_parts", textSent };
    }
    return { ok: true, parts, usage, textSent };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    if (name === "AbortError") return { ok: false, model, reason: "timeout", textSent };
    return { ok: false, model, reason: "network", detail: error instanceof Error ? error.message : undefined, textSent };
  } finally {
    clearTimeout(timer);
  }
}

function extractError(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    const body = Array.isArray(parsed) ? parsed[0] : parsed;
    if (typeof body?.error?.message === "string") return body.error.message.slice(0, 300);
  } catch {
    // không phải JSON
  }
  return raw.slice(0, 300);
}

export async function runAgent(params: {
  apiKey: string;
  models: string[];
  systemPrompt: string;
  contents: Content[];
  tool: Record<string, unknown>;
  execute: ToolExecutor;
  maxRounds: number;
  reasoningEffort: string;
  perModelTimeoutMs: number;
  totalBudgetMs: number;
  emit: (event: AgentEvent) => void;
}): Promise<AgentResult> {
  const base = resolveNativeBase();
  const startedAt = Date.now();
  const deadline = startedAt + params.totalBudgetMs;
  const contents = [...params.contents];
  const attempts: ModelAttempt[] = [];
  const failures: ModelFailure[] = [];
  const usage: AgentUsage = { promptTokens: 0, completionTokens: 0, thinkingTokens: 0, cachedTokens: 0 };
  let rounds = 0;

  for (let round = 1; round <= params.maxRounds; round += 1) {
    rounds = round;
    const final = round === params.maxRounds;
    let roundResult: { parts: Part[]; model: string } | null = null;
    let stopAll = false;

    for (const model of params.models) {
      const remaining = deadline - Date.now();
      if (remaining < MIN_ATTEMPT_MS) break;
      const thinking = thinkingConfig(model, params.reasoningEffort);
      const body = {
        systemInstruction: { parts: [{ text: params.systemPrompt }] },
        contents: contentsFor(model, contents),
        tools: [{ functionDeclarations: [params.tool] }],
        toolConfig: { functionCallingConfig: { mode: final ? "NONE" : "AUTO" } },
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: 4096,
          ...(thinking ? { thinkingConfig: thinking } : {}),
        },
      };
      const callStartedAt = Date.now();
      let outcome = await streamOnce({
        base, apiKey: params.apiKey, model, body,
        firstChunkTimeoutMs: Math.min(params.perModelTimeoutMs, remaining),
        deadline,
        onText: (text) => params.emit({ type: "delta", text }),
      });
      // Model không nhận mức suy nghĩ đã cài → gọi lại 1 lần không gửi thinkingConfig.
      if (!outcome.ok && thinking && outcome.status === 400 && /thinking/i.test(outcome.detail ?? "")) {
        modelsWithoutThinking.add(model);
        const { thinkingConfig: _drop, ...generationConfig } = body.generationConfig as Record<string, unknown>;
        outcome = await streamOnce({
          base, apiKey: params.apiKey, model, body: { ...body, generationConfig },
          firstChunkTimeoutMs: Math.min(params.perModelTimeoutMs, Math.max(MIN_ATTEMPT_MS, deadline - Date.now())),
          deadline,
          onText: (text) => params.emit({ type: "delta", text }),
        });
      }
      const ms = Date.now() - callStartedAt;
      if (outcome.ok) {
        attempts.push({ model, ok: true, ms, round, thinkingTokens: outcome.usage.thinkingTokens || undefined });
        markModelSuccess(model);
        usage.promptTokens += outcome.usage.promptTokens;
        usage.completionTokens += outcome.usage.completionTokens;
        usage.thinkingTokens += outcome.usage.thinkingTokens;
        usage.cachedTokens += outcome.usage.cachedTokens;
        roundResult = { parts: outcome.parts, model };
        break;
      }
      const { textSent, ...failure } = outcome;
      attempts.push({ model, ok: false, reason: failure.reason, status: failure.status, ms, round, detail: failure.detail?.slice(0, 200) });
      markModelFailure(model, failure.reason);
      failures.push(failure);
      console.error("[Assistant] Model failed", { model, round, reason: failure.reason, status: failure.status, detail: failure.detail });
      if (textSent) params.emit({ type: "reset" });
      if (failure.reason === "auth") {
        stopAll = true;
        break;
      }
    }

    if (!roundResult) return { ok: false, failures, rounds, usage, attempts };
    if (stopAll) break;

    const { parts, model } = roundResult;
    contents.push({ role: "model", parts, by: model });
    const calls = parts.filter((part) => part.functionCall).map((part) => part.functionCall!);
    const text = parts.filter((part) => part.text).map((part) => part.text).join("").trim();

    if (calls.length === 0) {
      return { ok: true, answer: text, model, rounds, usage, attempts };
    }
    // Có chữ đi kèm lượt gọi hàm (hiếm): xoá phần chữ đã hiện, chờ câu trả lời sau khi tra.
    if (text) params.emit({ type: "reset" });

    const limited = calls.slice(0, MAX_CALLS_PER_ROUND);
    params.emit({ type: "tool", calls: limited.map((call) => ({ name: call.name, args: call.args ?? {} })) });
    const results = await Promise.all(
      calls.map((call, index) =>
        index < MAX_CALLS_PER_ROUND
          ? params.execute({ name: call.name, args: call.args ?? {} })
          : Promise.resolve({ _loi: `Quá ${MAX_CALLS_PER_ROUND} lần tra trong một lượt; gộp bớt bằng tong_hop.` }),
      ),
    );
    contents.push({
      role: "user",
      parts: calls.map((call, index) => ({
        functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response: { result: results[index] } },
      })),
    });
  }

  return { ok: false, failures: failures.length ? failures : [{ ok: false, model: "-", reason: "empty", detail: "max_rounds" }], rounds, usage, attempts };
}
