/** Cạnh dài tối đa của ảnh đại diện sau khi thu nhỏ (đủ nét cho khung 80px ở màn hình 3x). */
const MAX_SIDE = 384;
const QUALITY = 0.85;

function loadImage(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      URL.revokeObjectURL(url);
      resolve(image);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Không đọc được ảnh."));
    };
    image.src = url;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  type: string,
): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, type, QUALITY));
}

/**
 * Thu nhỏ ảnh đại diện ngay trên trình duyệt trước khi upload (WEBP, hoặc JPEG
 * nếu trình duyệt không xuất được WEBP). Lỗi hoặc ảnh không nhỏ đi thì trả lại
 * file gốc để server tự kiểm tra như cũ.
 */
export async function shrinkAvatarImage(file: File): Promise<File> {
  try {
    const image = await loadImage(file);
    const scale = Math.min(
      1,
      MAX_SIDE / Math.max(image.naturalWidth, image.naturalHeight),
    );
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (!context) return file;
    context.imageSmoothingQuality = "high";

    context.drawImage(image, 0, 0, width, height);
    let blob = await canvasToBlob(canvas, "image/webp");

    // Safari cũ trả PNG khi không hỗ trợ WEBP → chuyển sang JPEG nền trắng.
    if (!blob || blob.type !== "image/webp") {
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, width, height);
      context.drawImage(image, 0, 0, width, height);
      blob = await canvasToBlob(canvas, "image/jpeg");
    }
    if (!blob || blob.size >= file.size) return file;

    const extension = blob.type === "image/webp" ? "webp" : "jpg";
    const baseName = file.name.replace(/\.[^.]+$/, "") || "avatar";
    return new File([blob], `${baseName}.${extension}`, { type: blob.type });
  } catch {
    return file;
  }
}
