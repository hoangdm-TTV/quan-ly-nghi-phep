import "server-only";

/** Gọi model qua API tương thích OpenAI (mặc định Gemini). Dùng chung cho chat và nút "Thử model". */

export const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

export function resolveBaseUrl() {
  return (process.env.AI_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

export type FailureReason = "overloaded" | "rate_limit" | "not_found" | "auth" | "timeout" | "empty" | "bad_response" | "network" | "cancelled" | "other";
export type ModelFailure = { ok: false; model: string; reason: FailureReason; status?: number; detail?: string };
export type ModelUsage = { promptTokens: number | null; completionTokens: number | null; thinkingTokens: number | null };
export type ModelOutcome = { ok: true; answer: string; usage: ModelUsage } | ModelFailure;

function reasonFromStatus(status: number): FailureReason {
  if (status === 503 || status === 500 || status === 502 || status === 504) return "overloaded";
  if (status === 429) return "rate_limit";
  if (status === 404 || status === 400) return "not_found";
  if (status === 401 || status === 403) return "auth";
  return "other";
}

/** Model không nhận mức suy nghĩ đã cài (vd. gemini-4-* từ chối "minimal") → lần sau gọi không gửi reasoning_effort. */
const modelsWithoutEffort = new Set<string>();
const isUnsupportedEffortError = (status: number, detail: string) => status === 400 && /thinking level|reasoning/i.test(detail);

export async function callModel(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  timeoutMs: number;
  /** Mức "suy nghĩ" của Gemini: none | minimal | low | medium | high. */
  reasoningEffort: string;
  maxTokens?: number;
  /** Huỷ từ bên ngoài (vd. model khác đã trả lời trước) → reason "cancelled". */
  signal?: AbortSignal;
  /** Có thì gọi dạng stream: mỗi đoạn chữ mới được đẩy ra ngay (chữ đầu tiên hiện sau ~1s). */
  onDelta?: (text: string) => void;
  /** Khi đã có chữ đầu tiên: thời gian tối đa để stream nốt phần còn lại (mặc định = timeoutMs). */
  streamTimeoutMs?: number;
}): Promise<ModelOutcome> {
  const { baseUrl, apiKey, model, messages, timeoutMs, maxTokens = 2048, signal, onDelta } = params;
  const isGemini = baseUrl.includes("generativelanguage.googleapis.com");
  const sendEffort = isGemini && !modelsWithoutEffort.has(model);
  const reasoningEffort = sendEffort ? params.reasoningEffort : null;
  const controller = new AbortController();
  let timer = setTimeout(() => controller.abort(), timeoutMs);
  const onExternalAbort = () => controller.abort();
  if (signal?.aborted) controller.abort();
  else signal?.addEventListener("abort", onExternalAbort, { once: true });
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        // Thấp để trả lời bám sát dữ liệu/tài liệu, ít "sáng tác".
        temperature: 0.1,
        max_tokens: maxTokens,
        ...(reasoningEffort ? { reasoning_effort: reasoningEffort } : {}),
        ...(onDelta ? { stream: true, stream_options: { include_usage: true } } : {}),
        messages,
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    if (response.ok && onDelta) {
      return await readStream(response, model, onDelta, () => {
        // Đã có chữ đầu tiên: đổi sang hạn chờ cho phần còn lại của câu trả lời.
        clearTimeout(timer);
        timer = setTimeout(() => controller.abort(), params.streamTimeoutMs ?? timeoutMs);
      });
    }

    const raw = await response.text();
    if (!response.ok) {
      const detail = extractErrorMessage(raw);
      if (reasoningEffort && isUnsupportedEffortError(response.status, detail)) {
        modelsWithoutEffort.add(model);
        clearTimeout(timer);
        signal?.removeEventListener("abort", onExternalAbort);
        return callModel(params); // gọi lại 1 lần, không gửi reasoning_effort
      }
      return { ok: false, model, reason: reasonFromStatus(response.status), status: response.status, detail };
    }

    let result: OpenAiPayload | null;
    try {
      result = JSON.parse(raw);
    } catch {
      return { ok: false, model, reason: "bad_response", status: response.status, detail: raw.slice(0, 200) };
    }
    const answer = result?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return { ok: false, model, reason: "empty", detail: result?.choices?.[0]?.finish_reason || "no_finish_reason" };
    }
    return { ok: true, answer: answer.trim(), usage: parseUsage(result?.usage) };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    if (name === "AbortError") return { ok: false, model, reason: signal?.aborted ? "cancelled" : "timeout" };
    return { ok: false, model, reason: "network", detail: error instanceof Error ? error.message : undefined };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}

/** Phần JSON trả về của API kiểu OpenAI mà code này có đọc. */
type OpenAiUsage = { prompt_tokens?: unknown; completion_tokens?: unknown; total_tokens?: unknown };
type OpenAiPayload = {
  choices?: {
    message?: { content?: unknown };
    delta?: { content?: unknown };
    finish_reason?: string | null;
  }[];
  usage?: OpenAiUsage;
};

const finiteOrNull = (value: unknown): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

function parseUsage(usage: OpenAiUsage | null | undefined): ModelUsage {
  const prompt = finiteOrNull(usage?.prompt_tokens);
  const completion = finiteOrNull(usage?.completion_tokens);
  const total = finiteOrNull(usage?.total_tokens);
  return {
    promptTokens: prompt,
    completionTokens: completion,
    // Gemini tính token "suy nghĩ" vào total_tokens nhưng không vào completion_tokens.
    thinkingTokens:
      total !== null && prompt !== null && completion !== null
        ? Math.max(0, total - prompt - completion)
        : null,
  };
}

/** Đọc stream SSE kiểu OpenAI ("data: {...}" mỗi dòng, kết thúc "data: [DONE]"). */
async function readStream(
  response: Response,
  model: string,
  onDelta: (text: string) => void,
  onFirstToken: () => void,
): Promise<ModelOutcome> {
  if (!response.body) return { ok: false, model, reason: "bad_response", status: response.status, detail: "no_body" };
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let answer = "";
  let usage: OpenAiUsage | null = null;
  let finishReason: string | null = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line.startsWith("data:")) continue;
      const data = line.slice(5).trim();
      if (!data || data === "[DONE]") continue;
      let event: OpenAiPayload | null;
      try {
        event = JSON.parse(data);
      } catch {
        continue;
      }
      const delta = event?.choices?.[0]?.delta?.content;
      if (typeof delta === "string" && delta) {
        if (!answer) onFirstToken();
        answer += delta;
        onDelta(delta);
      }
      finishReason = event?.choices?.[0]?.finish_reason || finishReason;
      if (event?.usage) usage = event.usage;
    }
  }
  if (!answer.trim()) return { ok: false, model, reason: "empty", detail: finishReason || "no_finish_reason" };
  return { ok: true, answer: answer.trim(), usage: parseUsage(usage) };
}

/** Lấy câu báo lỗi của nhà cung cấp (Gemini trả về {error:{message}} hoặc [{error:{message}}]). */
function extractErrorMessage(raw: string): string {
  try {
    const parsed = JSON.parse(raw);
    const body = Array.isArray(parsed) ? parsed[0] : parsed;
    const message = body?.error?.message;
    if (typeof message === "string") return message.slice(0, 300);
  } catch {
    // không phải JSON
  }
  return raw.slice(0, 300);
}
