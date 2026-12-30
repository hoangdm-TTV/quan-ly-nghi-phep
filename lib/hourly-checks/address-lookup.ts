import "server-only";
import { formatAddress } from "./place";

/**
 * Đổi tọa độ thành tên đường, phường, tỉnh bằng Nominatim (OpenStreetMap), miễn phí, không cần khóa.
 * Chỉ gửi tọa độ đã làm tròn, không gửi tên hay tài khoản. Quy định của họ: tối đa 1 lượt mỗi giây, phải nhớ lại
 * kết quả, phải ghi nguồn OpenStreetMap. Lỗi hoặc chậm thì trả về null, ảnh vẫn chụp được.
 */
const DEFAULT_URL = "https://nominatim.openstreetmap.org";
const TIMEOUT_MS = 4_000;
const SPACING_MS = 1_100;
/** Xếp hàng lâu hơn mức này thì bỏ qua, không bắt người chấm chờ. */
const MAX_QUEUE_MS = 3_500;
const MAX_CACHED = 500;

const cached = new Map<string, string | null>();
const pending = new Map<string, Promise<string | null>>();
let nextSlot = 0;

async function request(latitude: string, longitude: string, key: string): Promise<string | null> {
  const wait = Math.max(0, nextSlot - Date.now());
  if (wait > MAX_QUEUE_MS) return null;
  nextSlot = Date.now() + wait + SPACING_MS;
  if (wait) await new Promise((resolve) => setTimeout(resolve, wait));

  const params = new URLSearchParams({
    format: "jsonv2", layer: "address", zoom: "18", "accept-language": "vi", lat: latitude, lon: longitude,
  });
  try {
    const response = await fetch(`${process.env.NOMINATIM_URL?.trim() || DEFAULT_URL}/reverse?${params}`, {
      headers: { "User-Agent": "attendance-web/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) {
      console.warn("[Address Lookup] status", response.status);
      return null;
    }
    const address = formatAddress(((await response.json()) as { address?: unknown }).address);
    if (cached.size >= MAX_CACHED) cached.delete(cached.keys().next().value!);
    cached.set(key, address);
    return address;
  } catch (error) {
    console.warn("[Address Lookup]", error instanceof Error ? error.name : error);
    return null;
  }
}

export async function lookupAddress(latitude: number, longitude: number): Promise<string | null> {
  // 4 số lẻ là ô khoảng 11 m: mọi người chấm cùng một chỗ dùng chung một kết quả.
  const [lat, lon] = [latitude.toFixed(4), longitude.toFixed(4)];
  const key = `${lat},${lon}`;
  const known = cached.get(key);
  if (known !== undefined) return known;
  const running = pending.get(key) ?? request(lat, lon, key).finally(() => pending.delete(key));
  pending.set(key, running);
  return running;
}
