/** Vị trí lúc chấm công: chọn lần đo tốt, viết sai số và địa chỉ. Dùng được ở cả trình duyệt và máy chủ. */

/** Sai số lớn hơn mức này thì coi là chưa chính xác: không in tọa độ và tên đường lên ảnh. */
export const MAX_ACCURACY_M = 50;
/** Lần đo tốt đã cũ quá mức này thì nhường cho lần đo mới, vì người chấm có thể đã đi chỗ khác. */
const STALE_MS = 30_000;

export interface Fix {
  latitude: number;
  longitude: number;
  accuracy: number;
  /** Lúc đo, mili giây. */
  at: number;
}

export const isPrecise = (accuracy: number) => accuracy <= MAX_ACCURACY_M;

/** Giữ lần đo sai số nhỏ nhất; định vị trong nhà hay nhảy qua lại giữa vài mét và vài trăm mét. */
export function betterFix(current: Fix | null, next: Fix): Fix {
  if (!current || next.accuracy <= current.accuracy) return next;
  return isPrecise(next.accuracy) && next.at - current.at > STALE_MS ? next : current;
}

/** Làm tròn lên để 50,4 m không hiện thành "50 m" mà vẫn bị báo chưa chính xác. */
export const accuracyLabel = (meters: number) =>
  meters < 1000 ? `${Math.ceil(meters)} m` : `${(Math.round(meters / 100) / 10).toLocaleString("vi-VN")} km`;

/** Các cấp địa chỉ của OpenStreetMap, từ nhỏ đến lớn. Mỗi nhóm lấy tên đầu tiên có. */
const ADDRESS_PARTS = [
  ["road", "pedestrian", "footway"],
  ["suburb", "quarter", "village", "town", "city_district"],
  ["city", "state", "province"],
];

/**
 * "Phố Đinh Tiên Hoàng, Phường Hoàn Kiếm, Hà Nội"; không có gì thì null.
 * Không lấy số nhà: sai số vài chục mét dễ ra số của nhà bên cạnh.
 */
export function formatAddress(address: unknown): string | null {
  if (!address || typeof address !== "object") return null;
  const values = address as Record<string, unknown>;
  const names = ADDRESS_PARTS.map((keys) =>
    keys.map((key) => values[key]).find((value): value is string => typeof value === "string" && value.trim() !== ""),
  ).filter((name) => name !== undefined);
  return names.length ? [...new Set(names)].join(", ") : null;
}
