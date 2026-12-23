"use server";

import { z } from "zod";
import {
  loginIpAccountRateKey,
  loginIpRateKey,
  loginRateKey,
} from "./login-rate-limit";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getUserByLogin } from "@/lib/db/queries/users";
import { query } from "@/lib/db/pool";
import { UserWithPassword } from "@/lib/types/user";
import { verifyPassword } from "./password";
import {
  createSession,
  setSessionCookie,
  deleteSession,
  clearSessionCookie,
  getSessionIdFromCookie,
} from "./session";

const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Vui lòng nhập tên đăng nhập").max(100),
  password: z
    .string()
    .min(6, "Mật khẩu phải từ 6 ký tự trở lên")
    .refine(
      (value) => Buffer.byteLength(value, "utf8") <= 72,
      "Mật khẩu không hợp lệ",
    ),
});
const LOGIN_WINDOW_MINUTES = 15;
/** Giới hạn trong mỗi cửa sổ 15 phút. */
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

/**
 * Hash bcrypt giả (cùng cost với mật khẩu thật) để tài khoản không tồn tại vẫn
 * tốn thời gian kiểm tra như tài khoản có thật → không dò được username qua
 * thời gian phản hồi.
 */
const DUMMY_PASSWORD_HASH =
  "$2a$10$rqxLm.ss9smlpTsiUIbwzOTOeX/F78cHlc38HZt/6Ol7k57UeBJtu";

/** IP người dùng (qua reverse proxy: X-Forwarded-For đầu tiên, hoặc X-Real-IP). */
async function getClientIp(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for")?.split(",")[0]?.trim();
  return forwarded || headerList.get("x-real-ip")?.trim() || "unknown";
}

async function cleanupLoginRateLimits(): Promise<void> {
  // Keep abandoned login-identifier hashes from accumulating indefinitely.
  await query(
    `DELETE FROM login_rate_limits
      WHERE rate_key IN (
        SELECT rate_key FROM login_rate_limits
         WHERE window_started_at < NOW() - INTERVAL '1 day'
         ORDER BY window_started_at
         LIMIT 100
      )`,
  );
}

/** Tăng bộ đếm của các khoá trong cùng 1 câu lệnh; trả về số lần mới theo khoá. */
async function reserveLoginAttempts(
  keys: string[],
): Promise<Map<string, number>> {
  const result = await query<{ rate_key: string; attempt_count: number }>(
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
       END
     RETURNING rate_key, failed_attempts::int AS attempt_count`,
    [keys, LOGIN_WINDOW_MINUTES],
  );
  return new Map(result.rows.map((row) => [row.rate_key, row.attempt_count]));
}

export type ActionState = {
  success?: boolean;
  error?: string;
};

/**
 * Server Action xử lý đăng nhập an toàn
 */
export async function loginAction(
  prevState: ActionState | null,
  formData: FormData,
): Promise<ActionState> {
  const rawIdentifier = formData.get("identifier");
  const rawPassword = formData.get("password");

  const validated = loginSchema.safeParse({
    identifier: rawIdentifier,
    password: rawPassword,
  });

  if (!validated.success) {
    return {
      error:
        validated.error.issues[0]?.message || "Dữ liệu nhập vào không hợp lệ",
    };
  }

  const { identifier, password } = validated.data;
  let user: UserWithPassword | null = null;

  try {
    user = await getUserByLogin(identifier);
    const accountName = user?.login_username || identifier;
    const ip = await getClientIp();
    const accountKey = loginRateKey(accountName);
    const ipKey = loginIpRateKey(ip);
    const ipAccountKey = loginIpAccountRateKey(ip, accountName);

    await cleanupLoginRateLimits();
    const counts = await reserveLoginAttempts([
      ipAccountKey,
      ipKey,
      accountKey,
    ]);
    const overLimit =
      (counts.get(ipAccountKey) ?? Infinity) > LOGIN_LIMITS.ipAccount ||
      (counts.get(ipKey) ?? Infinity) > LOGIN_LIMITS.ip ||
      (counts.get(accountKey) ?? Infinity) > LOGIN_LIMITS.account;
    if (overLimit) {
      return {
        error:
          "Tên đăng nhập hoặc mật khẩu không chính xác. Vui lòng thử lại sau 15 phút.",
      };
    }

    // 2. Xác minh mật khẩu trước để người ngoài không dò được tình trạng tài khoản.
    // Không có tài khoản vẫn chạy bcrypt với hash giả để thời gian phản hồi như nhau.
    const isPasswordValid = await verifyPassword(
      password,
      user?.password_hash || DUMMY_PASSWORD_HASH,
    );
    if (!user || !user.password_hash || !isPasswordValid) {
      return { error: "Tên đăng nhập hoặc mật khẩu không chính xác" };
    }

    // 3. Kiểm tra tài khoản có bị vô hiệu hóa không
    if (!user.is_active || user.employment_status !== "ACTIVE") {
      return {
        error:
          user.employment_status === "TERMINATED"
            ? "Tài khoản đã được đánh dấu nghỉ việc."
            : "Tài khoản đang bị tạm khóa.",
      };
    }

    // Đăng nhập đúng: xoá bộ đếm của tài khoản (giữ bộ đếm theo IP, để không
    // reset được bằng cách xen kẽ đăng nhập vào tài khoản của chính mình).
    await query(
      "DELETE FROM login_rate_limits WHERE rate_key = ANY($1::text[])",
      [[accountKey, ipAccountKey]],
    );

    // Trình duyệt còn cookie phiên cũ: huỷ phiên đó trong DB.
    const previousSessionId = await getSessionIdFromCookie();
    if (previousSessionId) await deleteSession(previousSessionId);

    // 4. Tạo session an toàn phía server
    const { sessionId, expiresAt } = await createSession(user.id);

    // 5. Thiết lập Cookie HttpOnly an toàn
    await setSessionCookie(sessionId, expiresAt);
  } catch (err: any) {
    console.error("[Login Action Error]", err);
    return {
      error:
        "Hệ thống đang bận hoặc có lỗi kết nối database. Vui lòng thử lại sau.",
    };
  }

  // 6. Chuyển hướng tới trang nội bộ sau khi đăng nhập thành công
  redirect("/");
}

/**
 * Server Action xử lý đăng xuất an toàn
 */
export async function logoutAction(): Promise<void> {
  const sessionId = await getSessionIdFromCookie();
  if (sessionId) {
    try {
      await deleteSession(sessionId);
    } catch (err) {
      console.error("[Logout Action Error]", err);
    }
  }

  await clearSessionCookie();
  redirect("/login");
}
