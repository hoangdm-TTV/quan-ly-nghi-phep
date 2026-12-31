import { hasRole } from "@/lib/auth/roles";
import type { SafeUser } from "@/lib/types/user";

/** Vai trò được xem báo cáo chuyên sâu (Tổng quan) và trang xếp hạng nghỉ. */
export function canViewAdvancedReport(user: SafeUser): boolean {
  return (
    hasRole(user, "ADMIN") ||
    hasRole(user, "TEAM_LEAD") ||
    hasRole(user, "MANAGER") ||
    hasRole(user, "DIRECTOR") ||
    hasRole(user, "ACCOUNTANT")
  );
}
