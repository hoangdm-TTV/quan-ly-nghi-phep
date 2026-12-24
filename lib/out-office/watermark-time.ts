import "server-only";
import { resolveNativeBase } from "@/lib/assistant/gemini-agent";
import { assistantModelChain, getAiSettings } from "@/lib/assistant/ai-settings";
import { orderModelsByHealth } from "@/lib/assistant/chat-log";
import { parseWatermarkAnswer } from "@/lib/out-office/return-photo";

/**
 * Ảnh Timemark mất EXIF (gửi qua Zalo/Messenger, Timemark lưu lại ảnh, ...) vẫn còn
 * chữ giờ in trên ảnh → nhờ Gemini đọc chữ đó. Lỗi/hết giờ/không đọc được → null
 * (đơn vẫn hoàn tất, giờ về tính theo lúc tải như trước).
 * Đo 23/12/2026: gemini-3.1-flash-lite / flash-lite-latest đọc đúng ảnh thật trong 1,5–3s.
 */

const PROMPT = `Ảnh này chụp bằng app Timemark, có in ngày giờ lên ảnh (giờ lớn dạng HH:MM, thường cạnh chữ "Điểm danh", và dòng ngày như "Thứ Ba, 22 Tháng 12,2026").
Chỉ đọc chữ ngày giờ IN TRÊN ẢNH, không đoán, không dùng nội dung khác.
Trả về JSON: {"date":"YYYY-MM-DD","time":"HH:MM"}. Không thấy rõ ngày hoặc giờ thì để null.`;

const PER_MODEL_TIMEOUT_MS = 8_000;
const TOTAL_TIMEOUT_MS = 15_000;
const MAX_MODELS_TRIED = 2;

async function askModel(
  base: string,
  apiKey: string,
  model: string,
  body: string,
  timeoutMs: number,
): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${base}/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" },
      body,
      signal: controller.signal,
      cache: "no-store",
    });
    if (!response.ok) {
      console.warn("[Watermark Time] model", model, "status", response.status);
      return null;
    }
    const payload = (await response.json()) as {
      candidates?: { content?: { parts?: { text?: unknown }[] } }[];
    };
    const text = payload.candidates?.[0]?.content?.parts
      ?.map((part) => (typeof part.text === "string" ? part.text : ""))
      .join("")
      .trim();
    return text || null;
  } catch (error) {
    console.warn("[Watermark Time] model", model, error instanceof Error ? error.name : error);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Đọc giờ Timemark in trên ảnh. `reference` (thường là lúc tải) để loại kết quả lệch ngày quá xa. */
export async function readWatermarkTakenAt(
  bytes: Buffer,
  mimeType: string,
  reference: Date,
): Promise<Date | null> {
  const apiKey = process.env.AI_API_KEY;
  if (!apiKey) return null;
  const settings = await getAiSettings();
  const models = orderModelsByHealth(assistantModelChain(settings)).slice(0, MAX_MODELS_TRIED);
  if (!models.length) return null;

  const base = process.env.AI_BASE_URL?.trim() && !process.env.AI_BASE_URL.includes("generativelanguage.googleapis.com")
    ? null // Đang dùng nhà cung cấp khác Gemini: không có API đọc ảnh tương ứng.
    : resolveNativeBase();
  if (!base) return null;

  const body = JSON.stringify({
    contents: [
      {
        role: "user",
        parts: [{ inlineData: { mimeType, data: bytes.toString("base64") } }, { text: PROMPT }],
      },
    ],
    generationConfig: { temperature: 0, responseMimeType: "application/json", maxOutputTokens: 200 },
  });

  const deadline = Date.now() + TOTAL_TIMEOUT_MS;
  for (const model of models) {
    const remaining = deadline - Date.now();
    if (remaining < 1_000) break;
    const answer = await askModel(base, apiKey, model, body, Math.min(PER_MODEL_TIMEOUT_MS, remaining));
    if (answer === null) continue; // lỗi mạng/quá tải → thử model sau
    return parseWatermarkAnswer(answer, reference); // model đã trả lời: tin kết quả (kể cả "không thấy")
  }
  return null;
}
