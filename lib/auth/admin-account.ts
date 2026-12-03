import type { SafeUser } from "@/lib/types/user";

export const PRIMARY_ADMIN_EMAIL = "admin@trithucvietbn.com";

export function canManageHr(user: Pick<SafeUser, "role">): boolean {
  return user.role === "ADMIN";
}
