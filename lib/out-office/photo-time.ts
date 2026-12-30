import "server-only";
import {
  detectReturnPhotoType,
  MAX_RETURN_PHOTO_SIZE,
  readPhotoTakenAt,
  type PhotoTimeSource,
  type ReturnPhotoType,
} from "./return-photo";
import { readWatermarkTakenAt } from "./watermark-time";

/** Ảnh Timemark đã đọc giờ chụp. Dùng cho xác nhận đã về và chấm công theo giờ. */
export type TimedPhoto = {
  bytes: Buffer;
  type: ReturnPhotoType;
  takenAt: Date | null;
  timeSource: PhotoTimeSource | null;
};

/** Kiểm tra tệp gửi lên: dung lượng và loại ảnh theo byte đầu tệp. */
export async function readPhotoFile(
  value: FormDataEntryValue | null,
): Promise<{ error: string } | Pick<TimedPhoto, "bytes" | "type">> {
  if (!value || typeof value === "string") {
    return { error: "Vui lòng chọn ảnh Timemark." };
  }
  if (value.size <= 0 || value.size > MAX_RETURN_PHOTO_SIZE) {
    return { error: "Ảnh phải có dung lượng từ 1 byte đến 5MB." };
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(await value.arrayBuffer());
  } catch {
    return { error: "Không đọc được ảnh. Vui lòng thử lại." };
  }
  const type = detectReturnPhotoType(bytes);
  if (!type) return { error: "Chỉ nhận ảnh JPEG hoặc PNG." };
  return { bytes, type };
}

/** Giờ chụp: EXIF trước; ảnh mất EXIF thì đọc giờ Timemark in trên ảnh. */
export async function resolveTakenAt(
  bytes: Buffer,
  type: ReturnPhotoType,
): Promise<Pick<TimedPhoto, "takenAt" | "timeSource">> {
  const exifTime = await readPhotoTakenAt(bytes);
  if (exifTime) return { takenAt: exifTime, timeSource: "EXIF" };
  const watermarkTime = await readWatermarkTakenAt(bytes, type, new Date()).catch((error) => {
    console.error("[Return Photo Watermark Error]", error);
    return null;
  });
  return { takenAt: watermarkTime, timeSource: watermarkTime ? "WATERMARK" : null };
}
