import { runInBatches } from "@/lib/db/batches";
import { query } from "@/lib/db/pool";
import { enabledModels, getAiSettings } from "@/lib/assistant/ai-settings";
import { pageOf, type PageRequest } from "@/lib/pagination";
import type { ToolCallLog } from "@/lib/assistant/tools";

export type ModelLimit = { rpm: number | null; rpd: number | null };

/** Kỳ xem thống kê trên trang Giám sát AI. */
export type MonitorPeriod = "today" | "7d" | "30d";
export type LogFilter = "all" | "error" | "down" | "up" | "fallback";

export const PERIOD_LABELS: Record<MonitorPeriod, string> = { today: "Hôm nay", "7d": "7 ngày", "30d": "30 ngày" };
export const FILTER_LABELS: Record<LogFilter, string> = {
  all: "Tất cả",
  error: "Lỗi",
  down: "Bị chấm 👎",
  up: "Được chấm 👍",
  fallback: "Dùng model dự phòng",
};

const LOG_RETENTION_DAYS = 90;

/** Mốc đầu kỳ theo giờ Việt Nam (SQL, không nhận tham số người dùng). */
const PERIOD_START_SQL: Record<MonitorPeriod, string> = {
  today: `(date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh')`,
  "7d": `(date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh' - INTERVAL '6 days')`,
  "30d": `(date_trunc('day', NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh') AT TIME ZONE 'Asia/Ho_Chi_Minh' - INTERVAL '29 days')`,
};

/** Hạn mức theo ngày của Gemini được đặt lại lúc 0h giờ Thái Bình Dương (14–15h giờ Việt Nam). */
const QUOTA_DAY_START_SQL = `(date_trunc('day', NOW() AT TIME ZONE 'America/Los_Angeles') AT TIME ZONE 'America/Los_Angeles')`;

export type MonitorSummary = {
  total: number;
  ok: number;
  errors: number;
  fallback: number;
  avgTotalMs: number | null;
  p95TotalMs: number | null;
  avgAiMs: number | null;
  avgPrepareMs: number | null;
  thumbsUp: number;
  thumbsDown: number;
  promptTokens: number;
  completionTokens: number;
  users: number;
};

export type ModelStat = {
  model: string;
  calls: number;
  ok: number;
  rateLimit: number;
  overloaded: number;
  timeout: number;
  otherFail: number;
  avgOkMs: number | null;
  p95OkMs: number | null;
  thumbsUp: number;
  thumbsDown: number;
};

export type ModelQuota = {
  model: string;
  inChain: boolean;
  position: number | null;
  callsLastMinute: number;
  callsToday: number;
  rateLimitedToday: number;
  limit: ModelLimit | null;
};

export type ErrorStat = { code: string; count: number; lastAt: string; sample: string | null };
export type TopQuestion = { question: string; count: number; errors: number; thumbsDown: number };

export type LogRow = {
  id: string;
  created_at: string;
  full_name: string | null;
  user_roles: string[];
  question: string;
  answer: string | null;
  status: "ok" | "error";
  error_code: string | null;
  error_message: string | null;
  model: string | null;
  attempts: Array<{ model: string; ok: boolean; reason?: string; status?: number; ms: number; detail?: string; thinkingTokens?: number; round?: number }>;
  /** Các lần tra dữ liệu (cột thêm ở migration 017; chưa chạy → mảng rỗng). */
  tool_calls: ToolCallLog[];
  rounds: number | null;
  prepare_ms: number | null;
  ai_ms: number | null;
  total_ms: number | null;
  prompt_tokens: number | null;
  completion_tokens: number | null;
  feedback: number | null;
};

const toNumber = (value: unknown) => (value === null || value === undefined ? null : Math.round(Number(value)));

/** Dọn hằng ngày (lib/maintenance/daily-cleanup.ts), trả về số dòng đã xóa. */
export async function purgeOldLogs(): Promise<number> {
  return runInBatches(
    `DELETE FROM ai_chat_logs
      WHERE id IN (SELECT id FROM ai_chat_logs WHERE created_at < NOW() - make_interval(days => $1) LIMIT $2)`,
    [LOG_RETENTION_DAYS],
  );
}

export async function getMonitorSummary(period: MonitorPeriod): Promise<MonitorSummary> {
  const { rows } = await query(
    `SELECT COUNT(*)::int AS total,
            COUNT(*) FILTER (WHERE status = 'ok')::int AS ok,
            COUNT(*) FILTER (WHERE status = 'error')::int AS errors,
            COUNT(*) FILTER (WHERE status = 'ok' AND EXISTS (SELECT 1 FROM jsonb_array_elements(attempts) x WHERE NOT (x->>'ok')::boolean AND COALESCE(x->>'reason', '') <> 'cancelled'))::int AS fallback,
            AVG(total_ms) FILTER (WHERE status = 'ok') AS avg_total_ms,
            percentile_cont(0.95) WITHIN GROUP (ORDER BY total_ms) FILTER (WHERE status = 'ok') AS p95_total_ms,
            AVG(ai_ms) FILTER (WHERE status = 'ok') AS avg_ai_ms,
            AVG(prepare_ms) FILTER (WHERE status = 'ok') AS avg_prepare_ms,
            COUNT(*) FILTER (WHERE feedback = 1)::int AS thumbs_up,
            COUNT(*) FILTER (WHERE feedback = -1)::int AS thumbs_down,
            COALESCE(SUM(prompt_tokens), 0)::bigint AS prompt_tokens,
            COALESCE(SUM(completion_tokens), 0)::bigint AS completion_tokens,
            COUNT(DISTINCT user_id)::int AS users
       FROM ai_chat_logs
      WHERE created_at >= ${PERIOD_START_SQL[period]}`,
  );
  const row = rows[0] ?? {};
  return {
    total: row.total ?? 0,
    ok: row.ok ?? 0,
    errors: row.errors ?? 0,
    fallback: row.fallback ?? 0,
    avgTotalMs: toNumber(row.avg_total_ms),
    p95TotalMs: toNumber(row.p95_total_ms),
    avgAiMs: toNumber(row.avg_ai_ms),
    avgPrepareMs: toNumber(row.avg_prepare_ms),
    thumbsUp: row.thumbs_up ?? 0,
    thumbsDown: row.thumbs_down ?? 0,
    promptTokens: Number(row.prompt_tokens ?? 0),
    completionTokens: Number(row.completion_tokens ?? 0),
    users: row.users ?? 0,
  };
}

/** Thống kê theo từng lượt gọi model (một câu hỏi có thể gọi nhiều model khi model trước lỗi). */
export async function getModelStats(period: MonitorPeriod): Promise<ModelStat[]> {
  const { rows } = await query(
    `SELECT a->>'model' AS model,
            COUNT(*)::int AS calls,
            COUNT(*) FILTER (WHERE (a->>'ok')::boolean)::int AS ok,
            COUNT(*) FILTER (WHERE a->>'reason' = 'rate_limit')::int AS rate_limit,
            COUNT(*) FILTER (WHERE a->>'reason' = 'overloaded')::int AS overloaded,
            COUNT(*) FILTER (WHERE a->>'reason' = 'timeout')::int AS timeout,
            COUNT(*) FILTER (WHERE NOT (a->>'ok')::boolean
                               AND COALESCE(a->>'reason', '') NOT IN ('rate_limit', 'overloaded', 'timeout', 'cancelled'))::int AS other_fail,
            AVG((a->>'ms')::int) FILTER (WHERE (a->>'ok')::boolean) AS avg_ok_ms,
            percentile_cont(0.95) WITHIN GROUP (ORDER BY (a->>'ms')::int) FILTER (WHERE (a->>'ok')::boolean) AS p95_ok_ms,
            COUNT(*) FILTER (WHERE (a->>'ok')::boolean AND l.feedback = 1)::int AS thumbs_up,
            COUNT(*) FILTER (WHERE (a->>'ok')::boolean AND l.feedback = -1)::int AS thumbs_down
       FROM ai_chat_logs l
       CROSS JOIN LATERAL jsonb_array_elements(l.attempts) a
      WHERE l.created_at >= ${PERIOD_START_SQL[period]}
      GROUP BY 1
      ORDER BY calls DESC`,
  );
  return rows.map((row) => ({
    model: row.model,
    calls: row.calls,
    ok: row.ok,
    rateLimit: row.rate_limit,
    overloaded: row.overloaded,
    timeout: row.timeout,
    otherFail: row.other_fail,
    avgOkMs: toNumber(row.avg_ok_ms),
    p95OkMs: toNumber(row.p95_ok_ms),
    thumbsUp: row.thumbs_up,
    thumbsDown: row.thumbs_down,
  }));
}

/** Số lượt gọi đã dùng so với hạn mức (tự đếm, vì Gemini không trả về hạn mức còn lại). */
export async function getModelQuotas(): Promise<ModelQuota[]> {
  const settings = await getAiSettings();
  const chain = enabledModels(settings);
  const limits = Object.fromEntries(settings.models.map((item) => [item.model, { rpm: item.rpm, rpd: item.rpd }]));
  const { rows } = await query(
    `SELECT a->>'model' AS model,
            COUNT(*) FILTER (WHERE l.created_at >= NOW() - INTERVAL '1 minute')::int AS last_minute,
            COUNT(*)::int AS today,
            COUNT(*) FILTER (WHERE a->>'reason' = 'rate_limit')::int AS rate_limited
       FROM ai_chat_logs l
       CROSS JOIN LATERAL jsonb_array_elements(l.attempts) a
      WHERE l.created_at >= ${QUOTA_DAY_START_SQL}
      GROUP BY 1`,
  );
  const usage = new Map(rows.map((row) => [row.model as string, row]));
  const models = Array.from(new Set([...chain, ...Array.from(usage.keys())]));
  return models.map((model) => {
    const row = usage.get(model);
    const position = chain.indexOf(model);
    return {
      model,
      inChain: position >= 0,
      position: position >= 0 ? position + 1 : null,
      callsLastMinute: row?.last_minute ?? 0,
      callsToday: row?.today ?? 0,
      rateLimitedToday: row?.rate_limited ?? 0,
      limit: limits[model] ?? null,
    };
  });
}

export async function getErrorStats(period: MonitorPeriod): Promise<ErrorStat[]> {
  const { rows } = await query(
    `SELECT COALESCE(error_code, 'unknown') AS code,
            COUNT(*)::int AS count,
            TO_CHAR(MAX(created_at) AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') AS last_at,
            (ARRAY_AGG(error_message ORDER BY created_at DESC))[1] AS sample
       FROM ai_chat_logs
      WHERE status = 'error' AND created_at >= ${PERIOD_START_SQL[period]}
      GROUP BY 1
      ORDER BY count DESC`,
  );
  return rows.map((row) => ({ code: row.code, count: row.count, lastAt: row.last_at, sample: row.sample }));
}

/** Câu hỏi lặp lại nhiều nhất (gộp theo chữ thường, bỏ khoảng trắng thừa). */
export async function getTopQuestions(period: MonitorPeriod, limit = 10): Promise<TopQuestion[]> {
  const { rows } = await query(
    `SELECT (ARRAY_AGG(question ORDER BY created_at DESC))[1] AS question,
            COUNT(*)::int AS count,
            COUNT(*) FILTER (WHERE status = 'error')::int AS errors,
            COUNT(*) FILTER (WHERE feedback = -1)::int AS thumbs_down
       FROM ai_chat_logs
      WHERE created_at >= ${PERIOD_START_SQL[period]}
      GROUP BY LOWER(REGEXP_REPLACE(TRIM(question), '\\s+', ' ', 'g'))
      ORDER BY count DESC, MAX(created_at) DESC
      LIMIT $1`,
    [limit],
  );
  return rows.map((row) => ({ question: row.question, count: row.count, errors: row.errors, thumbsDown: row.thumbs_down }));
}

const FILTER_SQL: Record<LogFilter, string> = {
  all: "TRUE",
  error: "l.status = 'error'",
  down: "l.feedback = -1",
  up: "l.feedback = 1",
  fallback: "l.status = 'ok' AND EXISTS (SELECT 1 FROM jsonb_array_elements(l.attempts) x WHERE NOT (x->>'ok')::boolean AND COALESCE(x->>'reason', '') <> 'cancelled')",
};

export async function getLogs(params: {
  period: MonitorPeriod;
  filter: LogFilter;
  model?: string;
  search?: string;
  page: PageRequest;
}) {
  const values: unknown[] = [];
  const conditions = [`l.created_at >= ${PERIOD_START_SQL[params.period]}`, FILTER_SQL[params.filter]];
  if (params.model) {
    values.push(params.model);
    conditions.push(`l.model = $${values.length}`);
  }
  if (params.search) {
    values.push(`%${params.search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    conditions.push(`(l.question ILIKE $${values.length} OR u.full_name ILIKE $${values.length})`);
  }
  const where = conditions.join(" AND ");
  const countResult = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM ai_chat_logs l LEFT JOIN users u ON u.id = l.user_id WHERE ${where}`,
    values,
  );
  const { controls, rowLimit } = pageOf(params.page, countResult.rows[0].total);
  values.push(rowLimit.limit, rowLimit.offset);
  const { rows } = await query<LogRow>(
    `SELECT l.id,
            TO_CHAR(l.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI:SS DD/MM/YYYY') AS created_at,
            u.full_name, l.user_roles, l.question, l.answer, l.status, l.error_code, l.error_message,
            l.model, l.attempts, l.prepare_ms, l.ai_ms, l.total_ms, l.prompt_tokens, l.completion_tokens, l.feedback,
            COALESCE(to_jsonb(l)->'tool_calls', '[]'::jsonb) AS tool_calls,
            (to_jsonb(l)->>'rounds')::int AS rounds
       FROM ai_chat_logs l
       LEFT JOIN users u ON u.id = l.user_id
      WHERE ${where}
      ORDER BY l.created_at DESC, l.id
      LIMIT $${values.length - 1} OFFSET $${values.length}`,
    values,
  );
  return { rows, controls };
}
