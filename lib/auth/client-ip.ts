/** Giá trị dùng khi không xác định được IP một cách đáng tin. */
export const UNKNOWN_IP = "unknown";

type HeaderReader = { get(name: string): string | null };

/** Đọc TRUSTED_PROXY_HOPS: số nguyên ≥ 0; giá trị trống/không hợp lệ → 0 (không tin XFF). */
export function parseTrustedProxyHops(value: string | undefined): number {
  const trimmed = value?.trim() ?? "";
  return /^\d{1,2}$/.test(trimmed) ? Number(trimmed) : 0;
}

/**
 * IP người dùng theo số proxy tin cậy đứng trước app.
 * - 0: bỏ qua X-Forwarded-For, dùng X-Real-IP nếu có.
 * - N: phần tử thứ N tính từ CUỐI X-Forwarded-For. Mỗi proxy nối thêm IP nó thấy
 *   vào cuối, nên các phần tử đứng trước đó có thể do client tự điền.
 * Chuỗi ngắn hơn N nghĩa là request không đi đủ các proxy → "unknown".
 */
export function resolveClientIp(
  headers: HeaderReader,
  trustedProxyHops: number,
): string {
  if (trustedProxyHops <= 0) {
    return headers.get("x-real-ip")?.trim() || UNKNOWN_IP;
  }
  const chain = (headers.get("x-forwarded-for") ?? "").split(",");
  return chain.at(-trustedProxyHops)?.trim() || UNKNOWN_IP;
}
