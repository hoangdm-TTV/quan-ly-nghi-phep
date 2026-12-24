/**
 * Thứ tự gọi model của trợ lý — file thuần (không "server-only") để form cài đặt trên web
 * hiện đúng thứ tự máy chủ sẽ gọi, kể cả khi chưa lưu.
 *
 * Đo 22/12/2026 với prompt thật (~5k token, 8 câu × 7 model, có câu gọi công cụ):
 *  - gemini-3.1-flash-lite: 8/8, trung vị 1,8s, chậm nhất 2,4s → model chính.
 *  - gemini-flash-lite-latest: 8/8, 2,3s / 5,9s; gemini-3.5-flash-lite: 7/8 (503), 2,5s / 6,5s.
 * Đo lại 24/12/2026 (19 model × 9 lượt, native + gọi hàm, thinkingLevel minimal):
 *  - gemini-3.1-flash-lite: 17/18 trả lời, ~0,66s, gọi hàm và câu quy định đúng hết → vẫn là model chính.
 *  - gemini-3-flash-preview ~1,0s; gemini-3.5-flash-lite 0,9–1,9s; gemini-flash-lite-latest 0,8–2s (hay tính sai phép thâm niên).
 *  - gemini-3.5-flash 14–22s; gemini-4-hydrogen phần lớn 503/429, trả lời được thì 6–12s; 3.6-flash ~20s;
 *    3.7/3.8-flash, flash-latest, 4-helium/neon/carbon: 0/9 → bỏ. 2.5-flash(-lite), 4-argon: 404 (đã bị gỡ).
 */
export const DEFAULT_MODEL = "gemini-3.1-flash-lite";
export const DEFAULT_FALLBACK_MODELS = [
  "gemini-3-flash-preview",
  "gemini-3.5-flash-lite",
  "gemini-flash-lite-latest",
  "gemini-3.5-flash",
];

/** Chuỗi model đề xuất (đã đo), dùng làm đường lui cuối. */
export const RECOMMENDED_MODELS = [DEFAULT_MODEL, ...DEFAULT_FALLBACK_MODELS];

/** Model trả lời kém/hay quá tải: luôn bị đẩy xuống cuối chuỗi, dù cài đặt đặt ở đâu. Kèm lý do để hiện trên web. */
export const DEMOTED_MODELS: Record<string, string> = {
  "gemini-4-hydrogen": "Hay quá tải (503/429), chậm 6–12s, trả lời hay sai — đo 24/12/2026",
};

export const MAX_CHAIN_MODELS = 10;

export type ChainEntry = {
  model: string;
  /** "settings" = có trong cài đặt; "auto" = máy chủ tự nối thêm làm đường lui. */
  origin: "settings" | "auto";
  demoted: boolean;
};

/**
 * Chuỗi model thực tế: model đang bật theo cài đặt, nối thêm model đề xuất chưa có trong danh sách
 * (model Admin đã chủ động tắt thì không thêm lại), rồi đẩy model trong DEMOTED_MODELS xuống cuối.
 */
export function buildModelChain(models: Array<{ model: string; enabled: boolean }>): ChainEntry[] {
  const listed = new Set(models.map((item) => item.model));
  const entries: ChainEntry[] = [
    ...models.filter((item) => item.enabled).map((item) => ({ model: item.model, origin: "settings" as const, demoted: false })),
    ...RECOMMENDED_MODELS.filter((model) => !listed.has(model)).map((model) => ({ model, origin: "auto" as const, demoted: false })),
  ].map((entry) => ({ ...entry, demoted: Object.prototype.hasOwnProperty.call(DEMOTED_MODELS, entry.model) }));
  return [...entries.filter((entry) => !entry.demoted), ...entries.filter((entry) => entry.demoted)].slice(0, MAX_CHAIN_MODELS);
}
