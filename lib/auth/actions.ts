"use server";

import { z } from "zod";
import { parseTrustedProxyHops, resolveClientIp } from "./client-ip";
import {
  clearRateLimits,
  isRateLimited,
  loginIpAccountRateKey,
  loginRateKey,
  loginRateLimits,
  RATE_LIMITED_MESSAGE,
  recordFailedAttempt,
} from "./login-rate-limit";
import { redirect } from "next/navigation";
import { headers } from "next/headers";
import { getUserByLogin } from "@/lib/db/queries/users";
import { query } from "@/lib/db/pool";
import { removePushSubscription } from "@/lib/notifications/web-push-service";
import { UserWithPassword } from "@/lib/types/user";
import { safeNextPath } from "./next-path";
import { verifyPassword } from "./password";
import { getCurrentUser } from "./permissions";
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

/**
 * Hash bcrypt giả (cùng cost với mật khẩu thật) để tài khoản không tồn tại vẫn
 * tốn thời gian kiểm tra như tài khoản có thật → không dò được username qua
 * thời gian phản hồi.
 */
const DUMMY_PASSWORD_HASH =
  "$2a$10$rqxLm.ss9smlpTsiUIbwzOTOeX/F78cHlc38HZt/6Ol7k57UeBJtu";

/** Truy vấn qua `query` để lỗi DB không lộ chi tiết kết nối. */
const db = { query };

async function getClientIp(): Promise<string> {
  return resolveClientIp(
    await headers(),
    parseTrustedProxyHops(process.env.TRUSTED_PROXY_HOPS),
  );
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
    const limits = loginRateLimits(ip, accountName);

    // 1. Chỉ kiểm tra ngưỡng; lần thử chỉ được đếm khi mật khẩu sai (bước 2).
    if (await isRateLimited(db, limits)) {
      return { error: RATE_LIMITED_MESSAGE };
    }

    // 2. Xác minh mật khẩu trước để người ngoài không dò được tình trạng tài khoản.
    // Không có tài khoản vẫn chạy bcrypt với hash giả để thời gian phản hồi như nhau.
    const isPasswordValid = await verifyPassword(
      password,
      user?.password_hash || DUMMY_PASSWORD_HASH,
    );
    if (!user || !user.password_hash || !isPasswordValid) {
      await recordFailedAttempt(db, limits);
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
    await clearRateLimits(db, [
      loginRateKey(accountName),
      loginIpAccountRateKey(ip, accountName),
    ]);

    // Trình duyệt còn cookie phiên cũ: huỷ phiên đó trong DB.
    const previousSessionId = await getSessionIdFromCookie();
    if (previousSessionId) await deleteSession(previousSessionId);

    // 4. Tạo session an toàn phía server
    const { sessionId, expiresAt } = await createSession(user.id);

    // 5. Thiết lập Cookie HttpOnly an toàn
    await setSessionCookie(sessionId, expiresAt);
  } catch (err) {
    console.error("[Login Action Error]", err);
    return {
      error:
        "Hệ thống đang bận hoặc có lỗi kết nối database. Vui lòng thử lại sau.",
    };
  }

  // 6. Về trang đang mở dở trước khi hết phiên (vd: đơn trong thông báo), không có thì về trang chủ
  redirect(safeNextPath(formData.get("next")));
}

const pushEndpointSchema = z.string().url().max(2048);

/**
 * Server Action xử lý đăng xuất an toàn.
 * `pushEndpoint`: đăng ký push của thiết bị đang đăng xuất (nếu có). Xoá TRƯỚC
 * khi huỷ phiên vì cần phiên để biết chủ đăng ký; chỉ xoá được của chính mình.
 */
export async function logoutAction(pushEndpoint?: string | null): Promise<void> {
  const endpoint = pushEndpointSchema.safeParse(pushEndpoint);
  if (endpoint.success) {
    try {
      const user = await getCurrentUser();
      if (user) await removePushSubscription(user.id, endpoint.data);
    } catch (err) {
      // Không để lỗi gỡ push chặn việc đăng xuất.
      console.error("[Logout Push Cleanup Error]", err);
    }
  }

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
