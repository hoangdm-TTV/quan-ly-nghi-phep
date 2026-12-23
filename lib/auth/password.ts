import bcrypt from "bcryptjs";

const SALT_ROUNDS = 10;
/** Độ dài tối thiểu cho mật khẩu MỚI (mật khẩu cũ 6–7 ký tự vẫn đăng nhập được). */
export const MIN_NEW_PASSWORD_LENGTH = 8;

/**
 * Băm mật khẩu bằng bcrypt (an toàn một chiều)
 */
export async function hashPassword(plainPassword: string): Promise<string> {
  if (
    !plainPassword ||
    plainPassword.length < MIN_NEW_PASSWORD_LENGTH ||
    Buffer.byteLength(plainPassword, "utf8") > 72
  ) {
    throw new Error(
      `Password must be at least ${MIN_NEW_PASSWORD_LENGTH} characters and no more than 72 UTF-8 bytes.`,
    );
  }
  return bcrypt.hash(plainPassword, SALT_ROUNDS);
}

/**
 * Xác minh mật khẩu người dùng nhập với hash trong database
 */
export async function verifyPassword(
  plainPassword: string,
  hash: string,
): Promise<boolean> {
  if (!plainPassword || !hash) return false;
  try {
    return await bcrypt.compare(plainPassword, hash);
  } catch (err) {
    console.error("[Auth] Error comparing passwords:", err);
    return false;
  }
}
