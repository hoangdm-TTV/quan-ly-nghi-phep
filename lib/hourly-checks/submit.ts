import "server-only";
import { createHash } from "node:crypto";
import exifr from "exifr";
import { query } from "@/lib/db/pool";
import { readPhotoFile, resolveTakenAt, type TimedPhoto } from "@/lib/out-office/photo-time";
import type { TimeSource } from "./queries";

const MINUTE_MS = 60_000;
/** Mạng chậm: ảnh chụp trong ứng dụng gửi trễ tới chừng này vẫn lấy giờ lúc bấm chụp. */
const MAX_CAMERA_DELAY_MS = 5 * MINUTE_MS;
/** Ảnh Timemark được gửi bù trong ngày làm. */
const MAX_UPLOAD_AGE_MS = 12 * 60 * MINUTE_MS;
/** Đồng hồ điện thoại nhanh hơn máy chủ một chút thì vẫn nhận. */
const MAX_CLOCK_AHEAD_MS = 5 * MINUTE_MS;
/** Ảnh thu nhỏ để lưu; lớn hơn mức này thì coi như không hợp lệ và lưu ảnh gốc. */
const MAX_THUMBNAIL_BYTES = 600 * 1024;

export type Place = { latitude: number; longitude: number; accuracy: number | null };

const numberOf = (value: FormDataEntryValue | null) =>
  typeof value === "string" && value.trim() !== "" ? Number(value) : NaN;

/** Vị trí điện thoại gửi lên; thiếu hoặc sai thì null. */
export function readPlace(formData: FormData): Place | null {
  const latitude = numberOf(formData.get("latitude"));
  const longitude = numberOf(formData.get("longitude"));
  if (!(Math.abs(latitude) <= 90) || !(Math.abs(longitude) <= 180)) return null;
  const accuracy = numberOf(formData.get("accuracy"));
  return { latitude, longitude, accuracy: accuracy >= 0 && Number.isFinite(accuracy) ? accuracy : null };
}

async function readExifPlace(bytes: Buffer): Promise<Place | null> {
  try {
    const gps = await exifr.gps(bytes);
    if (!gps || !(Math.abs(gps.latitude) <= 90) || !(Math.abs(gps.longitude) <= 180)) return null;
    return { latitude: gps.latitude, longitude: gps.longitude, accuracy: null };
  } catch {
    return null;
  }
}

/** Giờ của ảnh chụp trong ứng dụng: lúc bấm chụp nếu gửi ngay, còn lại là lúc máy chủ nhận. */
export function cameraTakenAt(value: FormDataEntryValue | null, now: Date): Date {
  const captured = typeof value === "string" ? new Date(value) : null;
  const delay = captured ? now.getTime() - captured.getTime() : NaN;
  return captured && delay >= 0 && delay <= MAX_CAMERA_DELAY_MS ? captured : now;
}

export function uploadTimeError(takenAt: Date | null, now: Date): string | null {
  if (!takenAt) return "Không đọc được giờ trên ảnh. Hãy chọn ảnh gốc của Timemark hoặc bấm Chụp ảnh trong ứng dụng.";
  const age = now.getTime() - takenAt.getTime();
  if (age < -MAX_CLOCK_AHEAD_MS) return "Giờ trên ảnh muộn hơn giờ hiện tại. Hãy kiểm tra đồng hồ điện thoại.";
  if (age > MAX_UPLOAD_AGE_MS) return "Ảnh này chụp quá 12 giờ trước nên không dùng để chấm công được.";
  return null;
}

export interface ReadyCheck {
  /** Ảnh để lưu. */
  photo: Pick<TimedPhoto, "bytes" | "type">;
  /** Mã nhận ra ảnh gốc, để một ảnh không dùng được hai lần. */
  hash: string;
  takenAt: Date;
  timeSource: TimeSource;
  place: Place | null;
}

/** Ảnh đã dùng để chấm, kể cả lần chấm đã bị Admin xóa hoặc đã được thay bằng ảnh chụp sớm hơn. */
const isPhotoUsed = async (hash: string) =>
  (await query(
    `SELECT 1 FROM hourly_checks WHERE photo_hash = $1
     UNION ALL
     SELECT 1 FROM audit_logs
      WHERE entity_type = 'HOURLY_CHECK' AND action IN ('DELETE_HOURLY_CHECK', 'REPLACE_HOURLY_CHECK')
        AND before_data->>'photo_hash' = $1`,
    [hash],
  )).rows.length > 0;

/** Đọc và kiểm tra ảnh gửi lên, chưa ghi gì. */
export async function readCheck(formData: FormData, now: Date): Promise<{ error: string } | ReadyCheck> {
  const original = await readPhotoFile(formData.get("photo"));
  if ("error" in original) return original;
  const hash = createHash("sha256").update(original.bytes).digest("hex");
  // Kiểm tra trước khi đọc chữ trên ảnh vì bước đó gọi AI, mất vài giây.
  if (await isPhotoUsed(hash)) return { error: "Ảnh này đã dùng để chấm công rồi." };

  if (formData.get("source") === "CAMERA") {
    const takenAt = cameraTakenAt(formData.get("capturedAt"), now);
    return { photo: original, hash, takenAt, timeSource: "CAMERA", place: readPlace(formData) };
  }
  const { takenAt, timeSource } = await resolveTakenAt(original.bytes, original.type);
  const error = uploadTimeError(takenAt, now);
  if (error || !takenAt || !timeSource) return { error: error ?? "Không đọc được giờ trên ảnh." };

  // Phải đọc giờ từ ảnh gốc, nhưng chỉ lưu bản điện thoại đã thu nhỏ cho nhẹ database.
  const thumbnail = await readPhotoFile(formData.get("thumbnail"));
  const isUsable = !("error" in thumbnail) && thumbnail.bytes.length <= MAX_THUMBNAIL_BYTES;
  return {
    photo: isUsable ? thumbnail : original,
    hash,
    takenAt,
    timeSource,
    place: await readExifPlace(original.bytes),
  };
}

/**
 * Lưu lần chấm. Giờ đó đã có lần chấm sớm hơn thì giữ lần cũ và trả về false.
 * Thay ảnh cũ thì ghi mã ảnh đó vào nhật ký trong cùng câu lệnh, để không ai dùng lại được (`old` cần PostgreSQL 18).
 */
export async function saveCheck(userId: string, check: ReadyCheck): Promise<boolean> {
  const { photo, hash, takenAt, timeSource, place } = check;
  const result = await query(
    `WITH saved AS (
     INSERT INTO hourly_checks (user_id, work_date, hour, taken_at, time_source, latitude, longitude, accuracy_m,
                                photo_data, photo_type, photo_hash)
     SELECT $1, local.at::date, EXTRACT(HOUR FROM local.at), $2, $3, $4, $5, $6, $7, $8, $9
       FROM (SELECT $2::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh' AS at) local
     ON CONFLICT (user_id, work_date, hour) DO UPDATE
        SET taken_at = EXCLUDED.taken_at, time_source = EXCLUDED.time_source, latitude = EXCLUDED.latitude,
            longitude = EXCLUDED.longitude, accuracy_m = EXCLUDED.accuracy_m, photo_data = EXCLUDED.photo_data,
            photo_type = EXCLUDED.photo_type, photo_hash = EXCLUDED.photo_hash, created_at = NOW()
      WHERE EXCLUDED.taken_at < hourly_checks.taken_at
     RETURNING hourly_checks.id, old.user_id, old.work_date, old.hour, old.taken_at, old.time_source, old.photo_hash
     ), replaced AS (
       INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before_data)
       SELECT user_id, 'REPLACE_HOURLY_CHECK', 'HOURLY_CHECK', id, to_jsonb(saved) FROM saved WHERE photo_hash IS NOT NULL
     )
     SELECT id FROM saved`,
    [userId, takenAt, timeSource, place?.latitude ?? null, place?.longitude ?? null, place?.accuracy ?? null,
      photo.bytes, photo.type, hash],
  );
  return result.rows.length > 0;
}
