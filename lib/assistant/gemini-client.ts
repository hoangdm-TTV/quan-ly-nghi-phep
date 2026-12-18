/** Gọi model qua API tương thích OpenAI (mặc định Gemini). Dùng chung cho chat và nút "Thử model". */

export const DEFAULT_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/openai";

export function resolveBaseUrl() {
  return (process.env.AI_BASE_URL || DEFAULT_BASE_URL).replace(/\/$/, "");
}

export type FailureReason = "overloaded" | "rate_limit" | "not_found" | "auth" | "timeout" | "empty" | "bad_response" | "network" | "other";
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

export async function callModel(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  messages: Array<{ role: string; content: string }>;
  timeoutMs: number;
  /** Mức "suy nghĩ" của Gemini: none | minimal | low | medium | high. */
  reasoningEffort: string;
  maxTokens?: number;
}): Promise<ModelOutcome> {
  const { baseUrl, apiKey, model, messages, timeoutMs, reasoningEffort, maxTokens = 2048 } = params;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: maxTokens,
        ...(baseUrl.includes("generativelanguage.googleapis.com") ? { reasoning_effort: reasoningEffort } : {}),
        messages,
      }),
      signal: controller.signal,
      cache: "no-store",
    });

    const raw = await response.text();
    if (!response.ok) {
      return { ok: false, model, reason: reasonFromStatus(response.status), status: response.status, detail: extractErrorMessage(raw) };
    }

    let result: any;
    try {
      result = JSON.parse(raw);
    } catch {
      return { ok: false, model, reason: "bad_response", status: response.status, detail: raw.slice(0, 200) };
    }
    const answer = result?.choices?.[0]?.message?.content;
    if (typeof answer !== "string" || !answer.trim()) {
      return { ok: false, model, reason: "empty", detail: result?.choices?.[0]?.finish_reason || "no_finish_reason" };
    }
    const usage = result?.usage;
    return {
      ok: true,
      answer: answer.trim(),
      usage: {
        promptTokens: Number.isFinite(usage?.prompt_tokens) ? usage.prompt_tokens : null,
        completionTokens: Number.isFinite(usage?.completion_tokens) ? usage.completion_tokens : null,
        // Gemini tính token "suy nghĩ" vào total_tokens nhưng không vào completion_tokens.
        thinkingTokens: Number.isFinite(usage?.total_tokens) && Number.isFinite(usage?.prompt_tokens) && Number.isFinite(usage?.completion_tokens)
          ? Math.max(0, usage.total_tokens - usage.prompt_tokens - usage.completion_tokens)
          : null,
      },
    };
  } catch (error) {
    const name = error instanceof Error ? error.name : "unknown";
    return { ok: false, model, reason: name === "AbortError" ? "timeout" : "network", detail: error instanceof Error ? error.message : undefined };
  } finally {
    clearTimeout(timer);
  }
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
