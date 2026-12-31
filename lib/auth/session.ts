import crypto from "crypto";
import { cookies } from "next/headers";
import { runInBatches } from "@/lib/db/batches";
import { query } from "@/lib/db/pool";
import { hashSessionToken, sessionIdCandidates } from "./session-token";

const COOKIE_NAME = "app_session_id";
const SESSION_DURATION_DAYS = 7;

/**
 * Sinh chuỗi định danh session ngẫu nhiên bảo mật 256-bit
 */
function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

/**
 * Tạo session mới phía server và lưu vào bảng sessions
 */
export async function createSession(
  userId: string,
): Promise<{ sessionId: string; expiresAt: Date }> {
  const sessionId = generateSessionToken();
  const expiresAt = new Date();
  expiresAt.setDate(expiresAt.getDate() + SESSION_DURATION_DAYS);

  // DB lưu hash; token gốc chỉ nằm trong cookie HttpOnly của người dùng.
  await query(
    `INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)`,
    [hashSessionToken(sessionId), userId, expiresAt],
  );

  return { sessionId, expiresAt };
}

/**
 * Xóa session trong database khi đăng xuất
 */
export async function deleteSession(sessionId: string): Promise<void> {
  if (!sessionId) return;
  await query("DELETE FROM sessions WHERE id = ANY($1::text[])", [
    sessionIdCandidates(sessionId),
  ]);
}

/**
 * Xóa các session đã hết hạn, trả về số dòng đã xóa (dọn hằng ngày: lib/maintenance/daily-cleanup.ts)
 */
export async function cleanupExpiredSessions(): Promise<number> {
  return runInBatches(
    `DELETE FROM sessions
      WHERE id IN (SELECT id FROM sessions WHERE expires_at <= NOW() LIMIT $1)`,
  );
}

/**
 * Thiết lập Cookie session an toàn trên Header response
 */
export async function setSessionCookie(sessionId: string, expiresAt: Date) {
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, sessionId, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

/**
 * Lấy Session ID từ Cookie request
 */
export async function getSessionIdFromCookie(): Promise<string | undefined> {
  const cookieStore = await cookies();
  return cookieStore.get(COOKIE_NAME)?.value;
}

/**
 * Xóa Cookie session khỏi trình duyệt
 */
export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}
