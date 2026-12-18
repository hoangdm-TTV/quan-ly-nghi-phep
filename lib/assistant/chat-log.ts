import { query } from "@/lib/db/pool";

/** Một lượt gọi model (thành công hoặc lỗi) — lưu vào ai_chat_logs.attempts. */
export type ModelAttempt = {
  model: string;
  ok: boolean;
  reason?: string;
  status?: number;
  ms: number;
  /** Token "suy nghĩ" ẩn của model (Gemini), làm chậm câu trả lời. */
  thinkingTokens?: number;
  detail?: string;
};

export type ChatLogInput = {
  userId: string;
  userRoles: string[];
  question: string;
  answer?: string | null;
  status: "ok" | "error";
  errorCode?: string | null;
  errorMessage?: string | null;
  model?: string | null;
  attempts: ModelAttempt[];
  prepareMs?: number | null;
  aiMs?: number | null;
  totalMs: number;
  promptTokens?: number | null;
  completionTokens?: number | null;
};

/** Ghi nhật ký; lỗi ghi log (vd. chưa chạy migration 016) không được làm hỏng câu trả lời. */
export async function insertChatLog(input: ChatLogInput): Promise<string | null> {
  try {
    const result = await query<{ id: string }>(
      `INSERT INTO ai_chat_logs
         (user_id, user_roles, question, answer, status, error_code, error_message, model,
          attempts, prepare_ms, ai_ms, total_ms, prompt_tokens, completion_tokens)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14)
       RETURNING id`,
      [
        input.userId,
        input.userRoles,
        input.question.slice(0, 2000),
        input.answer ?? null,
        input.status,
        input.errorCode ?? null,
        input.errorMessage?.slice(0, 500) ?? null,
        input.model ?? null,
        JSON.stringify(input.attempts),
        input.prepareMs ?? null,
        input.aiMs ?? null,
        input.totalMs,
        input.promptTokens ?? null,
        input.completionTokens ?? null,
      ],
    );
    return result.rows[0]?.id ?? null;
  } catch (error) {
    console.error("[Assistant] Cannot write ai_chat_logs", { message: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

/* ---------- Tạm "nghỉ" model vừa hết lượt/quá tải để lần sau gọi model khác trước (tiết kiệm thời gian chờ). ---------- */

const COOLDOWN_MS: Record<string, number> = { rate_limit: 60_000, overloaded: 30_000, timeout: 60_000, not_found: 10 * 60_000 };
const cooldownUntil = new Map<string, number>();

export function markModelFailure(model: string, reason: string) {
  const ms = COOLDOWN_MS[reason];
  if (ms) cooldownUntil.set(model, Date.now() + ms);
}

export function markModelSuccess(model: string) {
  cooldownUntil.delete(model);
}

/** Model đang tạm nghỉ được đẩy xuống cuối chuỗi (không bỏ hẳn, để vẫn còn đường lui). */
export function orderModelsByHealth(models: string[]): string[] {
  const now = Date.now();
  const cooling = (model: string) => (cooldownUntil.get(model) ?? 0) > now;
  return [...models.filter((m) => !cooling(m)), ...models.filter(cooling)];
}
