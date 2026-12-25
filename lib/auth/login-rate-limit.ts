import { createHash } from "crypto";
import { UNKNOWN_IP } from "./client-ip";

type Queryable = {
  query: (text: string, params?: unknown[]) => Promise<unknown>;
};

/** Một bộ đếm và số lần sai tối đa của nó trong mỗi cửa sổ. */
export type RateLimit = { key: string; max: number };

export const RATE_LIMIT_WINDOW_MINUTES = 15;
export const RATE_LIMITED_MESSAGE = `Bạn đã thử quá nhiều lần, vui lòng thử lại sau ${RATE_LIMIT_WINDOW_MINUTES} phút.`;

/** Số lần SAI tối đa trong mỗi cửa sổ. */
const LOGIN_LIMITS = {
  /** Cùng IP + cùng tài khoản: chặt nhất, không ảnh hưởng người khác. */
  ipAccount: 8,
  /** Cùng IP, mọi tài khoản: chống thử 1 mật khẩu phổ biến trên nhiều tài khoản. */
  ip: 30,
  /**
   * Cùng tài khoản, mọi IP: chống dò mật khẩu từ nhiều máy. Đặt cao để người
   * ngoài khó cố tình khoá tài khoản của người khác.
   */
  account: 50,
} as const;
const PASSWORD_CHANGE_LIMIT = 5;

/** Khoá đếm số lần đăng nhập sai: sha256 của tên đăng nhập (viết thường). */
export function loginRateKey(identifier: string): string {
  return createHash("sha256")
    .update(identifier.trim().toLowerCase())
    .digest("hex");
}

/** Khoá đếm theo địa chỉ IP (chống thử 1 mật khẩu trên nhiều tài khoản). */
export function loginIpRateKey(ip: string): string {
  return loginRateKey(`ip:${ip}`);
}

/** Khoá đếm theo cặp IP + tài khoản (giới hạn chặt nhất, không làm phiền người khác). */
export function loginIpAccountRateKey(ip: string, identifier: string): string {
  return loginRateKey(`ip-account:${ip}|${identifier.trim().toLowerCase()}`);
}

/** Các bộ đếm áp dụng cho một lần đăng nhập. */
export function loginRateLimits(ip: string, accountName: string): RateLimit[] {
  const limits: RateLimit[] = [
    {
      key: loginIpAccountRateKey(ip, accountName),
      max: LOGIN_LIMITS.ipAccount,
    },
    { key: loginRateKey(accountName), max: LOGIN_LIMITS.account },
  ];
  // Không rõ IP thì mọi người chung một khoá: đếm theo IP sẽ chặn cả công ty.
  if (ip !== UNKNOWN_IP) {
    limits.push({ key: loginIpRateKey(ip), max: LOGIN_LIMITS.ip });
  }
  return limits;
}

/** Bộ đếm nhập sai mật khẩu hiện tại khi đổi mật khẩu (tách khỏi bộ đếm đăng nhập). */
export function passwordChangeRateLimit(userId: string): RateLimit {
  return {
    key: loginRateKey(`password-change:${userId}`),
    max: PASSWORD_CHANGE_LIMIT,
  };
}

/** Có bộ đếm nào đã chạm ngưỡng trong cửa sổ hiện tại không (chỉ đọc, không cộng). */
export async function isRateLimited(
  db: Queryable,
  limits: RateLimit[],
): Promise<boolean> {
  const { rows } = (await db.query(
    `SELECT rate_key, failed_attempts FROM login_rate_limits
      WHERE rate_key = ANY($1::text[])
        AND window_started_at > NOW() - ($2 * INTERVAL '1 minute')`,
    [limits.map((limit) => limit.key), RATE_LIMIT_WINDOW_MINUTES],
  )) as { rows: { rate_key: string; failed_attempts: number }[] };
  const counts = new Map(
    rows.map((row) => [row.rate_key, row.failed_attempts]),
  );
  return limits.some((limit) => (counts.get(limit.key) ?? 0) >= limit.max);
}

/** Ghi nhận một lần nhập SAI vào mọi bộ đếm; hết cửa sổ thì đếm lại từ 1. */
export async function recordFailedAttempt(
  db: Queryable,
  limits: RateLimit[],
): Promise<void> {
  // Dọn dần các khoá bỏ lâu để bảng không phình mãi.
  await db.query(
    `DELETE FROM login_rate_limits
      WHERE rate_key IN (
        SELECT rate_key FROM login_rate_limits
         WHERE window_started_at < NOW() - INTERVAL '1 day'
         ORDER BY window_started_at
         LIMIT 100
      )`,
  );
  // Khoá xếp theo thứ tự cố định để các lần ghi song song không deadlock.
  await db.query(
    `INSERT INTO login_rate_limits (rate_key, window_started_at, failed_attempts)
     SELECT key, NOW(), 1 FROM unnest($1::text[]) AS key
     ON CONFLICT (rate_key) DO UPDATE SET
       failed_attempts = CASE
         WHEN login_rate_limits.window_started_at <= NOW() - ($2 * INTERVAL '1 minute') THEN 1
         ELSE login_rate_limits.failed_attempts + 1
       END,
       window_started_at = CASE
         WHEN login_rate_limits.window_started_at <= NOW() - ($2 * INTERVAL '1 minute') THEN NOW()
         ELSE login_rate_limits.window_started_at
       END`,
    [limits.map((limit) => limit.key).sort(), RATE_LIMIT_WINDOW_MINUTES],
  );
}

/** Xoá các bộ đếm theo khoá (sau khi nhập đúng mật khẩu). */
export async function clearRateLimits(
  db: Queryable,
  keys: string[],
): Promise<void> {
  await db.query(
    "DELETE FROM login_rate_limits WHERE rate_key = ANY($1::text[])",
    [keys],
  );
}

/** Xoá bộ đếm đăng nhập sai của một tài khoản (dùng khi đổi/đặt lại mật khẩu). */
export async function clearLoginRateLimit(
  db: Queryable,
  loginUsername: string | null | undefined,
): Promise<void> {
  if (!loginUsername) return;
  await db.query("DELETE FROM login_rate_limits WHERE rate_key = $1", [
    loginRateKey(loginUsername),
  ]);
}
