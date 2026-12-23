import "server-only";
import { z } from "zod";
import { query } from "@/lib/db/pool";

/**
 * Cài đặt trợ lý AI do Admin chỉnh trên trang /admin/ai-monitor (bảng ai_settings, 1 dòng).
 * Chưa lưu trên web (hoặc chưa chạy migration) → dùng giá trị từ .env.
 * API key KHÔNG nằm ở đây: luôn đọc từ AI_API_KEY trong .env.
 */

export const REASONING_EFFORTS = ["none", "minimal", "low", "medium", "high"] as const;
export type ReasoningEffort = (typeof REASONING_EFFORTS)[number];

export const MODEL_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._\-/:]{0,79}$/;
export const TIMEOUT_OPTIONS_MS = [10_000, 15_000, 20_000, 30_000] as const;
/** Gửi lặp sang model dự phòng sau bấy nhiêu ms chưa có phản hồi; 0 = tắt. */
export const HEDGE_OPTIONS_MS = [0, 2_000, 3_000, 4_000, 6_000] as const;
export const DEFAULT_HEDGE_DELAY_MS = 3_000;
export const MAX_MODELS = 10;
export const ROLE_KEYS = ["STAFF", "TEAM_LEAD", "MANAGER", "ACCOUNTANT", "ADMIN", "DIRECTOR", "SECURITY"] as const;
export const DEFAULT_MAX_ROUNDS = 6;
export const MAX_EXTRA_INSTRUCTIONS = 2000;

export const modelSettingSchema = z.object({
  model: z.string().trim().regex(MODEL_NAME_PATTERN, "Tên model không hợp lệ"),
  enabled: z.boolean(),
  /** Hạn mức lượt/phút, lượt/ngày (chỉ để theo dõi, app không tự chặn). */
  rpm: z.number().int().min(1).max(100_000).nullable(),
  rpd: z.number().int().min(1).max(10_000_000).nullable(),
});

export const aiSettingsSchema = z
  .object({
    models: z.array(modelSettingSchema).min(1).max(MAX_MODELS),
    reasoningEffort: z.enum(REASONING_EFFORTS),
    perModelTimeoutMs: z.number().int().min(5_000).max(30_000),
    /** Gửi lặp (AI-13): model đang gọi chưa trả byte nào sau bấy nhiêu ms → gọi song song model kế tiếp, lấy model trả trước. 0 = tắt. */
    hedgeDelayMs: z.number().int().min(0).max(15_000).default(DEFAULT_HEDGE_DELAY_MS),
    /* Các trường dưới đây thêm ở AI-07 (gọi hàm); cài đặt cũ chưa có → dùng mặc định. */
    /** Tắt = trợ lý báo tạm ngừng, không gọi AI. */
    enabled: z.boolean().default(true),
    /** Số vòng gọi Gemini tối đa cho 1 câu hỏi (vòng cuối ép trả lời bằng số liệu đã tra). */
    maxRounds: z.number().int().min(2).max(10).default(DEFAULT_MAX_ROUNDS),
    /** Số câu hỏi tối đa mỗi ngày theo vai trò; null/thiếu = không giới hạn. Người nhiều vai trò lấy mức cao nhất. */
    dailyLimits: z.partialRecord(z.enum(ROLE_KEYS), z.number().int().min(0).max(10_000).nullable()).default({}),
    /** Nguồn dữ liệu bị tắt (key trong lib/assistant/catalog.ts). */
    disabledSources: z.array(z.string().max(40)).max(50).default([]),
    /** Lời dặn thêm cho AI (đặt sau tài liệu nghiệp vụ). */
    extraInstructions: z.string().max(MAX_EXTRA_INSTRUCTIONS).default(""),
  })
  .refine((value) => value.models.some((item) => item.enabled), { message: "Cần bật ít nhất 1 model" })
  .refine((value) => new Set(value.models.map((item) => item.model)).size === value.models.length, {
    message: "Tên model bị trùng",
  });

export type ModelSetting = z.infer<typeof modelSettingSchema>;
export type AiSettingsInput = z.infer<typeof aiSettingsSchema>;
export type AiSettings = AiSettingsInput & {
  source: "db" | "env";
  updatedAt: string | null;
  updatedByName: string | null;
};

/* ---------- Giá trị mặc định từ .env ---------- */

/**
 * Đo 22/12/2026 với prompt thật (~5k token, 8 câu × 7 model, có câu gọi công cụ):
 *  - gemini-3.1-flash-lite: 8/8, trung vị 1,8s, chậm nhất 2,4s → model chính.
 *  - gemini-flash-lite-latest: 8/8, 2,3s / 5,9s; gemini-3.5-flash-lite: 7/8 (503), 2,5s / 6,5s.
 *  - nhóm flash (3.5/3.6/3.7/3.8): 5–24s, một nửa số lần 503/429 → chỉ để dự phòng, xếp sau các bản lite (3.7/3.8 chậm nhất nên cuối cùng).
 */
const DEFAULT_MODEL = "gemini-3.1-flash-lite";
const DEFAULT_FALLBACK_MODELS = [
  "gemini-flash-lite-latest",
  "gemini-3.5-flash-lite",
  "gemini-3.5-flash",
  "gemini-3.6-flash",
  "gemini-3.7-flash",
  "gemini-3.8-flash",
];

/** Hạn mức ước lượng theo gói Free của Gemini — Admin sửa trên web hoặc qua AI_MODEL_LIMITS="model:rpm/rpd,...". */
const DEFAULT_LIMITS: Record<string, { rpm: number | null; rpd: number | null }> = {
  "gemini-3.5-flash": { rpm: 10, rpd: 250 },
  "gemini-3.6-flash": { rpm: 10, rpd: 250 },
  "gemini-3.7-flash": { rpm: 10, rpd: 250 },
  "gemini-3.8-flash": { rpm: 10, rpd: 250 },
  "gemini-3.5-flash-lite": { rpm: 15, rpd: 1000 },
  "gemini-3.1-flash-lite": { rpm: 15, rpd: 1000 },
  "gemini-flash-lite-latest": { rpm: 15, rpd: 1000 },
};

function parseList(value: string | undefined): string[] {
  return (value || "").split(",").map((item) => item.trim()).filter(Boolean);
}

function envLimits() {
  const limits = { ...DEFAULT_LIMITS };
  for (const item of parseList(process.env.AI_MODEL_LIMITS)) {
    const match = item.match(/^([^:]+):(\d*)\/(\d*)$/);
    if (match) limits[match[1].trim()] = { rpm: match[2] ? Number(match[2]) : null, rpd: match[3] ? Number(match[3]) : null };
  }
  return limits;
}

export function getEnvSettings(): AiSettings {
  const primary = process.env.AI_MODEL?.trim() || DEFAULT_MODEL;
  const fallbacks = process.env.AI_FALLBACK_MODELS === undefined ? DEFAULT_FALLBACK_MODELS : parseList(process.env.AI_FALLBACK_MODELS);
  const limits = envLimits();
  const effort = process.env.AI_REASONING_EFFORT?.trim() as ReasoningEffort | undefined;
  return {
    models: Array.from(new Set([primary, ...fallbacks]))
      .filter((model) => MODEL_NAME_PATTERN.test(model))
      .slice(0, MAX_MODELS)
      .map((model) => ({ model, enabled: true, rpm: limits[model]?.rpm ?? null, rpd: limits[model]?.rpd ?? null })),
    // "minimal": đo 18/12/2026 nhanh hơn "low" ~2,5s, chất lượng tra cứu như nhau.
    reasoningEffort: effort && REASONING_EFFORTS.includes(effort) ? effort : "minimal",
    // Model lite trả chữ đầu trong 1–3s; quá 15s gần như là quá tải → chuyển model sau sớm hơn.
    perModelTimeoutMs: 15_000,
    // Model lite thường trả byte đầu trong 1–2s; quá 3s gần như là đang nghẽn → gửi lặp sang model sau.
    hedgeDelayMs: process.env.AI_HEDGE_DELAY_MS !== undefined && /^\d+$/.test(process.env.AI_HEDGE_DELAY_MS)
      ? Math.min(Number(process.env.AI_HEDGE_DELAY_MS), 15_000)
      : DEFAULT_HEDGE_DELAY_MS,
    enabled: process.env.AI_ENABLED !== "false",
    maxRounds: DEFAULT_MAX_ROUNDS,
    dailyLimits: {},
    disabledSources: [],
    extraInstructions: "",
    source: "env",
    updatedAt: null,
    updatedByName: null,
  };
}

/* ---------- Đọc/ghi DB (có cache ngắn để mỗi câu hỏi không phải truy vấn thêm) ---------- */

const CACHE_MS = 15_000;
let cache: { value: AiSettings; expiresAt: number } | null = null;

export async function getAiSettings(options: { fresh?: boolean } = {}): Promise<AiSettings> {
  if (!options.fresh && cache && cache.expiresAt > Date.now()) return cache.value;
  let value: AiSettings;
  try {
    const { rows } = await query(
      `SELECT s.settings,
              TO_CHAR(s.updated_at AT TIME ZONE 'Asia/Ho_Chi_Minh', 'HH24:MI DD/MM/YYYY') AS updated_at,
              u.full_name AS updated_by_name
         FROM ai_settings s
         LEFT JOIN users u ON u.id = s.updated_by
        WHERE s.id = 1`,
    );
    const parsed = rows[0] ? aiSettingsSchema.safeParse(rows[0].settings) : null;
    value = parsed?.success
      ? { ...parsed.data, source: "db", updatedAt: rows[0].updated_at, updatedByName: rows[0].updated_by_name }
      : getEnvSettings();
  } catch {
    // Chưa chạy migration 016 hoặc DB lỗi tạm thời: vẫn chạy được bằng .env.
    value = getEnvSettings();
  }
  cache = { value, expiresAt: Date.now() + CACHE_MS };
  return value;
}

export async function saveAiSettings(input: AiSettingsInput, userId: string) {
  await query(
    `INSERT INTO ai_settings (id, settings, updated_by, updated_at)
     VALUES (1, $1::jsonb, $2, NOW())
     ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
    [JSON.stringify(input), userId],
  );
  cache = null;
}

/** Xoá cài đặt trên web → quay về .env. */
export async function resetAiSettings() {
  await query(`DELETE FROM ai_settings WHERE id = 1`);
  cache = null;
}

/** Số câu/ngày tối đa của người có các vai trò này (mức cao nhất); null = không giới hạn. */
export function dailyLimitFor(settings: AiSettings, roles: string[]): number | null {
  let best: number | null = -1;
  for (const role of roles) {
    const value = settings.dailyLimits[role as (typeof ROLE_KEYS)[number]];
    if (value === null || value === undefined) return null;
    if (best !== null && value > best) best = value;
  }
  return best === -1 ? null : best;
}

/** Các model đang bật, theo thứ tự ưu tiên. */
export function enabledModels(settings: AiSettings): string[] {
  return settings.models.filter((item) => item.enabled).map((item) => item.model);
}
