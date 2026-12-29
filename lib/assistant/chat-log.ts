import { query } from "@/lib/db/pool";
import type { ToolCallLog } from "@/lib/assistant/tools";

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
  /** Vòng gọi hàm thứ mấy (1 = lượt đầu). */
  round?: number;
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
  thinkingTokens?: number | null;
  cachedTokens?: number | null;
  toolCalls?: ToolCallLog[];
  rounds?: number | null;
};

const BASE_COLUMNS = `user_id, user_roles, question, answer, status, error_code, error_message, model,
          attempts, prepare_ms, ai_ms, total_ms, prompt_tokens, completion_tokens`;
const BASE_VALUES = `$1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11, $12, $13, $14`;

/** Ghi nhật ký; lỗi ghi log (vd. chưa chạy migration 016/017) không được làm hỏng câu trả lời. */
export async function insertChatLog(input: ChatLogInput): Promise<string | null> {
  const base = [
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
  ];
  try {
    const result = await query<{ id: string }>(
      `INSERT INTO ai_chat_logs (${BASE_COLUMNS}, tool_calls, rounds, thinking_tokens, cached_tokens)
       VALUES (${BASE_VALUES}, $15::jsonb, $16, $17, $18)
       RETURNING id`,
      [...base, JSON.stringify(input.toolCalls ?? []), input.rounds ?? null, input.thinkingTokens ?? null, input.cachedTokens ?? null],
    );
    return result.rows[0]?.id ?? null;
  } catch (error) {
    // Chưa chạy migration 017 (thiếu cột) → ghi theo cột cũ.
    if ((error as { code?: string }).code === "42703") {
      try {
        const result = await query<{ id: string }>(
          `INSERT INTO ai_chat_logs (${BASE_COLUMNS}) VALUES (${BASE_VALUES}) RETURNING id`,
          base,
        );
        return result.rows[0]?.id ?? null;
      } catch (inner) {
        error = inner;
      }
    }
    console.error("[Assistant] Cannot write ai_chat_logs", { message: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

/** Số câu hỏi người này đã hỏi AI hôm nay (giờ Việt Nam; không tính câu trả lời ngay từ FAQ và câu lỗi). */
export async function countQuestionsToday(userId: string): Promise<number | null> {
  try {
    const { rows } = await query<{ count: number }>(
      `SELECT COUNT(*)::int AS count FROM ai_chat_logs
        WHERE user_id = $1
          AND status = 'ok'
          AND COALESCE(model, '') <> 'faq'
          AND created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
      [userId],
    );
    return rows[0]?.count ?? 0;
  } catch (error) {
    // Không đếm được thì báo lỗi để nơi gọi chặn (fail-closed) khi có hạn mức.
    console.error("[Assistant] Cannot count questions today", { message: error instanceof Error ? error.message : String(error) });
    return null;
  }
}

/* ---------- Mỗi người chỉ 1 câu hỏi AI đang chạy: tránh gửi song song để vượt hạn mức ngày. ---------- */

const IN_FLIGHT_STALE_MS = 3 * 60_000;
const inFlightQuestions = new Map<string, number>();

/** true = được chạy (đã giữ chỗ); nhớ gọi releaseInFlight khi xong. */
export function tryAcquireInFlight(userId: string): boolean {
  const now = Date.now();
  const startedAt = inFlightQuestions.get(userId);
  if (startedAt !== undefined && now - startedAt < IN_FLIGHT_STALE_MS) return false;
  inFlightQuestions.set(userId, now);
  return true;
}

export function releaseInFlight(userId: string) {
  inFlightQuestions.delete(userId);
}

/* ---------- Giới hạn tốc độ: tối đa 10 câu/phút mỗi người (bộ nhớ trong tiến trình). ---------- */

const RATE_WINDOW_MS = 60_000;
const RATE_MAX = 10;
const recentQuestions = new Map<string, number[]>();

/** true = được hỏi tiếp (và ghi nhận lượt này). */
export function takeRateLimit(userId: string): boolean {
  const now = Date.now();
  const list = (recentQuestions.get(userId) ?? []).filter((at) => now - at < RATE_WINDOW_MS);
  if (list.length >= RATE_MAX) {
    recentQuestions.set(userId, list);
    return false;
  }
  list.push(now);
  recentQuestions.set(userId, list);
  return true;
}

/* ---------- Tạm "nghỉ" model vừa hết lượt/quá tải để lần sau gọi model khác trước (tiết kiệm thời gian chờ). ---------- */

const COOLDOWN_MS: Record<string, number> = { rate_limit: 60_000, overloaded: 30_000, slow: 45_000, timeout: 10 * 60_000, not_found: 10 * 60_000 };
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
