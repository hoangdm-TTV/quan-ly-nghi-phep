import type { SafeUser } from "@/lib/types/user";
import { hasRole } from "@/lib/auth/roles";

export const PRIMARY_ADMIN_EMAIL = "admin@trithucvietbn.com";

export function canManageHr(
  user: Pick<SafeUser, "role" | "roles">,
): boolean {
  return hasRole(user, "ADMIN");
}
