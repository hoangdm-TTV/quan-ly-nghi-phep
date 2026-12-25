/**
 * NGUỒN DUY NHẤT cho các host ngoài được coi là cùng app khi truy cập qua
 * proxy/tunnel đổi Host. Dùng ở next.config.mjs (Server Actions) và
 * lib/http/request-guard.ts (API route).
 * Viết bằng .mjs vì next.config.mjs không import được TypeScript.
 *
 * Chỉ liệt kê ĐÚNG host — KHÔNG dùng wildcard kiểu "*.devtunnels.ms" vì ai cũng
 * tạo được subdomain ở đó và dùng nó để giả mạo request (CSRF).
 */

/**
 * Tunnel để thử trên điện thoại khi phát triển. CHỈ dùng khi NODE_ENV=development:
 * tên tunnel có thể bị người khác chiếm lại nên production không được tin.
 */
export const DEV_TUNNEL_HOST = "l4dgp5bs-3000.asse.devtunnels.ms";

/**
 * Production chỉ nhận host khai báo trong SERVER_ACTION_ALLOWED_ORIGINS (phân cách dấu phẩy).
 * @returns {string[]}
 */
export function getAllowedOriginHosts() {
  const configured = (process.env.SERVER_ACTION_ALLOWED_ORIGINS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase())
    .filter(Boolean);
  return process.env.NODE_ENV === "development"
    ? [DEV_TUNNEL_HOST, "localhost:3000", ...configured]
    : configured;
}
