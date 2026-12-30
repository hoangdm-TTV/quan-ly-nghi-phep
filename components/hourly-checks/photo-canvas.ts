/** Vẽ, thu nhỏ và đóng dấu ảnh chấm công ngay trên điện thoại. */

/** Đủ nét để nhìn rõ mặt và nơi chụp, mà mỗi ảnh chỉ khoảng 100 KB. */
const MAX_SIDE = 960;
const QUALITY = 0.7;

function drawScaled(source: CanvasImageSource, width: number, height: number) {
  const scale = Math.min(1, MAX_SIDE / Math.max(width, height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(width * scale));
  canvas.height = Math.max(1, Math.round(height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Trình duyệt không vẽ được ảnh.");
  // Ảnh PNG trong suốt sang JPEG thì nền đen; tô trắng trước.
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { canvas, context };
}

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("Không tạo được ảnh."))), "image/jpeg", QUALITY),
  );

const dateFormat = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh", weekday: "long", day: "2-digit", month: "2-digit", year: "numeric",
});
const timeFormat = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" });

export const coordinateLabel = (latitude: number, longitude: number) => `${latitude.toFixed(6)}, ${longitude.toFixed(6)}`;

/** Ngắt chữ theo từ cho vừa bề ngang; cần đặt `context.font` trước. */
function wrapText(context: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const word of text.split(" ")) {
    const joined = lines.length ? `${lines[lines.length - 1]} ${word}` : word;
    if (lines.length && context.measureText(joined).width <= maxWidth) lines[lines.length - 1] = joined;
    else lines.push(word);
  }
  return lines;
}

/** Chụp khung hình đang hiện, in giờ, ngày, địa chỉ, tên và vị trí lên góc dưới như ảnh Timemark. */
export function captureStamped(
  video: HTMLVideoElement,
  stamp: { at: Date; name: string; address: string | null; place: string },
): Promise<Blob> {
  const { canvas, context } = drawScaled(video, video.videoWidth, video.videoHeight);
  const unit = Math.min(canvas.width, canvas.height) / 24;
  const padding = unit;
  const textFont = `600 ${unit}px system-ui, sans-serif`;
  context.font = textFont;
  const lines = [stamp.address, stamp.name, stamp.place].flatMap((text) =>
    text ? wrapText(context, text, canvas.width - padding * 2) : [],
  );
  const boxHeight = padding * 2 + unit * 3.4 + lines.length * unit * 1.45;
  const top = canvas.height - boxHeight;
  const gradient = context.createLinearGradient(0, top - unit * 2, 0, canvas.height);
  gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
  gradient.addColorStop(0.35, "rgba(0, 0, 0, 0.55)");
  gradient.addColorStop(1, "rgba(0, 0, 0, 0.75)");
  context.fillStyle = gradient;
  context.fillRect(0, top - unit * 2, canvas.width, boxHeight + unit * 2);
  context.fillStyle = "#ffffff";
  context.textBaseline = "top";
  context.font = `bold ${unit * 3}px system-ui, sans-serif`;
  const time = timeFormat.format(stamp.at);
  context.fillText(time, padding, top + padding);
  // Vạch vàng ngăn giờ với thứ, ngày.
  const barLeft = padding + context.measureText(time).width + unit * 0.6;
  context.fillStyle = "#facc15";
  context.fillRect(barLeft, top + padding + unit * 0.2, unit * 0.2, unit * 2.6);
  context.fillStyle = "#ffffff";
  context.font = textFont;
  const [weekday, date] = dateFormat.format(stamp.at).split(", ");
  context.fillText(date, barLeft + unit * 0.8, top + padding + unit * 0.3);
  context.fillText(weekday, barLeft + unit * 0.8, top + padding + unit * 1.7);
  lines.forEach((line, index) => {
    context.fillText(line, padding, top + padding + unit * 3.4 + index * unit * 1.45, canvas.width - padding * 2);
  });
  return toJpeg(canvas);
}

/** Bản thu nhỏ của ảnh đã chọn để lưu; lỗi thì null, máy chủ sẽ lưu ảnh gốc. */
export async function shrinkPhoto(file: File): Promise<Blob | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = url;
    });
    return await toJpeg(drawScaled(image, image.naturalWidth, image.naturalHeight).canvas);
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
