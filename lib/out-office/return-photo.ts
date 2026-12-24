import exifr from "exifr";

/** Ảnh Timemark xác nhận về: JPEG/PNG, tối đa 5MB, mỗi đơn 1 ảnh. */
export const MAX_RETURN_PHOTO_SIZE = 5 * 1024 * 1024;
export const RETURN_PHOTO_TYPES = ["image/jpeg", "image/png"] as const;
export type ReturnPhotoType = (typeof RETURN_PHOTO_TYPES)[number];

/** Giờ chụp lệch quá ngưỡng này so với lúc tải lên thì cảnh báo Kế toán. */
export const RETURN_PHOTO_MAX_GAP_MINUTES = 30;

const PNG_SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** Xác định loại ảnh theo byte đầu tệp (không tin `file.type` của trình duyệt). */
export function detectReturnPhotoType(bytes: Buffer): ReturnPhotoType | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(PNG_SIGNATURE)) {
    return "image/png";
  }
  return null;
}

/**
 * Đọc giờ chụp từ EXIF. EXIF không ghi múi giờ thì coi là giờ Việt Nam (+07:00).
 * Trả về null nếu ảnh không có EXIF hoặc giá trị không hợp lệ.
 */
export async function readPhotoTakenAt(bytes: Buffer): Promise<Date | null> {
  try {
    const exif = await exifr.parse(bytes, {
      pick: ["DateTimeOriginal", "CreateDate", "OffsetTimeOriginal", "OffsetTime"],
      reviveValues: false,
    });
    const raw: unknown = exif?.DateTimeOriginal ?? exif?.CreateDate;
    if (typeof raw !== "string") return null;
    const match = raw
      .trim()
      .match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
    if (!match) return null;
    const offsetRaw: unknown = exif?.OffsetTimeOriginal ?? exif?.OffsetTime;
    const offset =
      typeof offsetRaw === "string" && /^[+-]\d{2}:\d{2}$/.test(offsetRaw.trim())
        ? offsetRaw.trim()
        : "+07:00";
    const [, y, mo, d, h, mi, s] = match;
    const date = new Date(`${y}-${mo}-${d}T${h}:${mi}:${s}${offset}`);
    if (Number.isNaN(date.getTime()) || date.getFullYear() < 2000) return null;
    return date;
  } catch {
    return null;
  }
}

/** Nguồn giờ chụp: EXIF (metadata) | WATERMARK (chữ giờ Timemark in trên ảnh). */
export type PhotoTimeSource = "EXIF" | "WATERMARK";

/**
 * Đọc câu trả lời JSON của Gemini {"date":"YYYY-MM-DD","time":"HH:MM"} → Date (giờ VN).
 * Thiếu ngày hoặc giờ, sai định dạng, hay ngày lệch quá xa `reference` (> 2 ngày) → null.
 */
export function parseWatermarkAnswer(answer: string, reference: Date): Date | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(answer.replace(/^```(?:json)?\s*|\s*```$/g, "").trim());
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const { date, time } = parsed as { date?: unknown; time?: unknown };
  if (typeof date !== "string" || typeof time !== "string") return null;
  const dateMatch = date.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const timeMatch = time.trim().match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (!dateMatch || !timeMatch) return null;
  const [, y, mo, d] = dateMatch;
  const calendar = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d)));
  if (calendar.getUTCMonth() !== Number(mo) - 1 || calendar.getUTCDate() !== Number(d)) return null;
  const hour = Number(timeMatch[1]);
  const minute = Number(timeMatch[2]);
  const second = Number(timeMatch[3] ?? 0);
  if (hour > 23 || minute > 59 || second > 59) return null;
  const pad = (value: number) => String(value).padStart(2, "0");
  const result = new Date(`${y}-${mo}-${d}T${pad(hour)}:${pad(minute)}:${pad(second)}+07:00`);
  if (Number.isNaN(result.getTime())) return null;
  if (Math.abs(result.getTime() - reference.getTime()) > 2 * 24 * 60 * 60 * 1000) return null;
  return result;
}

/** Số phút giữa lúc tải lên và lúc chụp (> 0: chụp trước khi tải). */
export function minutesBetweenDates(later: Date, earlier: Date): number {
  return Math.round((later.getTime() - earlier.getTime()) / 60000);
}

/**
 * Cảnh báo cho Kế toán về ảnh xác nhận về. Trả về null nếu ảnh hợp lệ.
 * - hasTakenAt: ảnh có giờ chụp EXIF.
 * - takenBeforeDeparture: giờ chụp sớm hơn giờ Bảo vệ xác nhận ra.
 * - gapMinutes: lúc tải lên − lúc chụp (phút).
 */
export function getReturnPhotoWarning(input: {
  hasTakenAt: boolean;
  takenBeforeDeparture: boolean;
  gapMinutes: number | null;
}): string | null {
  if (!input.hasTakenAt) {
    return "Không đọc được giờ chụp (EXIF hoặc giờ in trên ảnh), cần kiểm tra ảnh.";
  }
  if (input.takenBeforeDeparture) {
    return "Giờ chụp ảnh sớm hơn giờ Bảo vệ xác nhận ra.";
  }
  if (
    input.gapMinutes !== null &&
    Math.abs(input.gapMinutes) > RETURN_PHOTO_MAX_GAP_MINUTES
  ) {
    return `Giờ chụp lệch ${Math.abs(input.gapMinutes)} phút so với lúc tải ảnh lên.`;
  }
  return null;
}
