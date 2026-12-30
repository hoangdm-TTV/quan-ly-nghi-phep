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
  ["quarter", "neighbourhood", "hamlet"],
  ["suburb", "village", "town", "city_district"],
];

/**
 * Tên tỉnh theo mã ISO 3166-2 mà OpenStreetMap trả về. Ở nhiều nơi trường `city` là tên vùng hay huyện cũ
 * ("Kinh Bắc", "Quế Võ") và không có `state`, chỉ mã này cho đúng tên tỉnh.
 */
const PROVINCES: Record<string, string> = {
  "VN-HN": "Hà Nội", "VN-HP": "Hải Phòng", "VN-DN": "Đà Nẵng", "VN-SG": "Thành phố Hồ Chí Minh", "VN-CT": "Cần Thơ",
  "VN-01": "Lai Châu", "VN-02": "Lào Cai", "VN-04": "Cao Bằng", "VN-05": "Sơn La", "VN-07": "Tuyên Quang",
  "VN-09": "Lạng Sơn", "VN-13": "Quảng Ninh", "VN-18": "Ninh Bình", "VN-21": "Thanh Hóa", "VN-22": "Nghệ An",
  "VN-23": "Hà Tĩnh", "VN-25": "Quảng Trị", "VN-26": "Huế", "VN-29": "Quảng Ngãi", "VN-30": "Gia Lai",
  "VN-33": "Đắk Lắk", "VN-34": "Khánh Hòa", "VN-35": "Lâm Đồng", "VN-37": "Tây Ninh", "VN-39": "Đồng Nai",
  "VN-44": "An Giang", "VN-45": "Đồng Tháp", "VN-49": "Vĩnh Long", "VN-56": "Bắc Ninh", "VN-59": "Cà Mau",
  "VN-66": "Hưng Yên", "VN-68": "Phú Thọ", "VN-69": "Thái Nguyên", "VN-71": "Điện Biên",
};

/**
 * "Ngõ 422 Đường Đàm Văn Tiết, Tự Thôn, Phường Nam Sơn, Bắc Ninh"; không có gì thì null.
 * Không lấy số nhà: sai số vài chục mét dễ ra số của nhà bên cạnh.
 */
export function formatAddress(address: unknown): string | null {
  if (!address || typeof address !== "object") return null;
  const values = address as Record<string, unknown>;
  const first = (keys: string[]) =>
    keys.map((key) => values[key]).find((value): value is string => typeof value === "string" && value.trim() !== "");
  const province = PROVINCES[String(values["ISO3166-2-lvl4"])] ?? first(["state", "province", "city"]);
  const names = [...ADDRESS_PARTS.map(first), province].filter((name) => name !== undefined);
  return names.length ? [...new Set(names)].join(", ") : null;
}
