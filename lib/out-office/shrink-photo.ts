import "server-only";
import type { TimedPhoto } from "./photo-time";

/** Vẫn đọc rõ giờ, ngày và địa chỉ in trên ảnh; nhẹ còn khoảng 1/7 ảnh điện thoại gửi lên. */
const MAX_SIDE = 1280;
const QUALITY = 75;

/**
 * Ảnh để lưu: bản thu nhỏ vẫn còn EXIF (giờ chụp, vị trí). Gọi sau khi đã đọc giờ từ ảnh gốc.
 * Không đọc được giờ thì giữ ảnh gốc cho người kiểm tra; thu nhỏ lỗi hoặc không nhẹ hơn cũng giữ ảnh gốc.
 */
export async function photoToStore({ bytes, type, takenAt }: TimedPhoto): Promise<Pick<TimedPhoto, "bytes" | "type">> {
  const original = { bytes, type };
  if (!takenAt) return original;
  try {
    // Nạp lúc cần: máy chủ không nạp được sharp thì nhân viên vẫn xác nhận về được.
    const { default: sharp } = await import("sharp");
    const small = await sharp(bytes)
      .autoOrient()
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: "inside", withoutEnlargement: true })
      .flatten({ background: "#fff" })
      .keepExif()
      .jpeg({ quality: QUALITY, mozjpeg: true })
      .toBuffer();
    return small.length < bytes.length ? { bytes: small, type: "image/jpeg" } : original;
  } catch (error) {
    console.error("[Shrink Photo Error]", error instanceof Error ? error.message : error);
    return original;
  }
}
