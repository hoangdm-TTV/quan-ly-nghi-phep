import { redirect } from "next/navigation";
import { cache } from "react";
import { getSessionIdFromCookie, getSession } from "./session";
import { getSafeUserById } from "@/lib/db/queries/users";
import { SafeUser } from "@/lib/types/user";
import { hasRole } from "@/lib/auth/roles";

/**
 * Lấy thông tin người dùng hiện tại từ session cookie
 * Trả về null nếu chưa đăng nhập, session hết hạn hoặc tài khoản bị khóa
 */
export const getCurrentUser = cache(
  async function getCurrentUser(): Promise<SafeUser | null> {
    const sessionId = getSessionIdFromCookie();
    if (!sessionId) return null;

    const session = await getSession(sessionId);
    if (!session) return null;

    const user = await getSafeUserById(session.user_id);
    if (!user || !user.is_active || user.employment_status !== "ACTIVE") {
      return null;
    }

    return user;
  },
);

/**
 * Bắt buộc người dùng phải đăng nhập để truy cập
 * Nếu chưa đăng nhập -> chuyển hướng về trang /login
 */
export async function requireAuth(): Promise<SafeUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect("/login");
  }
  return user;
}

/**
 * Kiểm tra quyền truy cập dữ liệu của một nhân viên cụ thể
 */
export function canAccessUserData(
  currentUser: SafeUser,
  targetUser: SafeUser,
): boolean {
  // Được truy cập dữ liệu của chính mình
  if (currentUser.id === targetUser.id) {
    return true;
  }

  // ADMIN and Director can access all employee records.
  if (hasRole(currentUser, "ADMIN") || hasRole(currentUser, "DIRECTOR")) {
    return true;
  }

  // Accountant can view all employee records for reconciliation.
  if (hasRole(currentUser, "ACCOUNTANT")) {
    return true;
  }

  // Manager được xem dữ liệu nhân viên trong cùng phòng ban
  if (
    hasRole(currentUser, "MANAGER") &&
    currentUser.department_id &&
    currentUser.department_id === targetUser.department_id
  ) {
    return true;
  }

  // Team Lead được xem dữ liệu thành viên trong cùng team.
  if (
    hasRole(currentUser, "TEAM_LEAD") &&
    currentUser.team_id &&
    currentUser.team_id === targetUser.team_id
  ) {
    return true;
  }

  // STAFF không được xem dữ liệu nhân viên khác.
  return false;
}
