import { createHash } from "crypto";

type Queryable = {
  query: (text: string, params?: unknown[]) => Promise<unknown>;
};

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
