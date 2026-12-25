"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import {
  clearLoginRateLimit,
  clearRateLimits,
  isRateLimited,
  passwordChangeRateLimit,
  RATE_LIMITED_MESSAGE,
  recordFailedAttempt,
} from "@/lib/auth/login-rate-limit";
import { getSessionIdFromCookie } from "@/lib/auth/session";
import { sessionIdCandidates } from "@/lib/auth/session-token";
import { detectFileType } from "@/lib/validation/file-signature";

export type ProfileActionState = {
  success?: boolean;
  error?: string;
};

const MAX_AVATAR_SIZE = 5 * 1024 * 1024;

export async function updateProfileAvatarAction(
  _prevState: ProfileActionState | null,
  formData: FormData,
): Promise<ProfileActionState> {
  const user = await requireAuth();
  const fileValue = formData.get("avatarFile");
  if (!fileValue || typeof fileValue === "string") {
    return { error: "Vui lòng chọn ảnh đại diện." };
  }

  const file = fileValue as File;
  if (file.size <= 0 || file.size > MAX_AVATAR_SIZE) {
    return {
      error: "Ảnh phải có dung lượng lớn hơn 0 và không vượt quá 5 MB.",
    };
  }
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
    return { error: "Chỉ chấp nhận ảnh JPEG, PNG hoặc WEBP." };
  }

  let imageData: Buffer;
  try {
    imageData = Buffer.from(await file.arrayBuffer());
  } catch {
    return { error: "Không thể đọc ảnh đã chọn. Vui lòng thử lại." };
  }

  if (detectFileType(imageData) !== file.type) {
    return {
      error: "Nội dung ảnh không khớp với định dạng JPEG, PNG hoặc WEBP.",
    };
  }

  await query(
    `UPDATE users
        SET avatar_data = $1,
            avatar_mime_type = $2,
            avatar_updated_at = NOW(),
            updated_at = NOW()
      WHERE id = $3 AND is_active = TRUE`,
    [imageData, file.type, user.id],
  );

  revalidatePath("/profile");
  revalidatePath("/");
  return { success: true };
}

const passwordSchema = z
  .object({
    currentPassword: z.string().min(1, "Vui lòng nhập mật khẩu hiện tại."),
    newPassword: z
      .string()
      .min(8, "Mật khẩu mới phải có ít nhất 8 ký tự.")
      .refine(
        (value) => Buffer.byteLength(value, "utf8") <= 72,
        "Mật khẩu mới không được vượt quá 72 byte.",
      ),
    confirmPassword: z.string().min(1, "Vui lòng nhập lại mật khẩu mới."),
  })
  .refine((value) => value.newPassword === value.confirmPassword, {
    message: "Mật khẩu xác nhận không khớp.",
    path: ["confirmPassword"],
  });

export async function changePasswordAction(
  _prevState: ProfileActionState | null,
  formData: FormData,
): Promise<ProfileActionState> {
  const user = await requireAuth();
  const parsed = passwordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success)
    return {
      error:
        parsed.error.issues[0]?.message || "Thông tin mật khẩu không hợp lệ.",
    };
  if (parsed.data.currentPassword === parsed.data.newPassword) {
    return { error: "Mật khẩu mới phải khác mật khẩu hiện tại." };
  }

  const rateLimit = passwordChangeRateLimit(user.id);
  try {
    const failure = await withTransaction(async (client): Promise<{ error: string } | null> => {
      const result = await client.query<{
        password_hash: string | null;
        login_username: string | null;
      }>(
        "SELECT password_hash, login_username FROM users WHERE id = $1 AND is_active = true FOR UPDATE",
        [user.id],
      );
      // Kiểm tra sau FOR UPDATE: các lần thử song song của cùng tài khoản phải xếp hàng.
      if (await isRateLimited(client, [rateLimit])) {
        return { error: RATE_LIMITED_MESSAGE };
      }
      const passwordHash = result.rows[0]?.password_hash;
      if (
        !passwordHash ||
        !(await verifyPassword(parsed.data.currentPassword, passwordHash))
      ) {
        // Trả về (không ném lỗi) để COMMIT giữ lại lần đếm; giao dịch chưa ghi gì khác.
        await recordFailedAttempt(client, [rateLimit]);
        return { error: "Mật khẩu hiện tại không chính xác." };
      }

      await client.query(
        "UPDATE users SET password_hash = $1, updated_at = NOW() WHERE id = $2",
        [await hashPassword(parsed.data.newPassword), user.id],
      );
      await clearLoginRateLimit(client, result.rows[0]?.login_username);
      await clearRateLimits(client, [rateLimit.key]);
      // Giữ phiên hiện tại, huỷ mọi phiên khác của tài khoản.
      const currentSessionId = (await getSessionIdFromCookie()) || "";
      await client.query(
        "DELETE FROM sessions WHERE user_id = $1 AND id <> ALL($2::text[])",
        [user.id, sessionIdCandidates(currentSessionId)],
      );
      return null;
    });
    if (failure) return failure;
  } catch (error) {
    console.error("[Change Password Error]", error);
    return {
      error: "Không thể cập nhật mật khẩu lúc này. Vui lòng thử lại sau.",
    };
  }
  revalidatePath("/profile");
  return { success: true };
}
