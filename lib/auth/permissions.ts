import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { loginUrlFor, REQUEST_PATH_HEADER } from "./next-path";
import { getSessionIdFromCookie } from "./session";
import { getSafeUserBySessionId } from "@/lib/db/queries/users";
import { SafeUser } from "@/lib/types/user";
import { getLedTeamIds, hasRole } from "@/lib/auth/roles";

/**
 * Lấy thông tin người dùng hiện tại từ session cookie
 * Trả về null nếu chưa đăng nhập, session hết hạn hoặc tài khoản bị khóa
 */
export const getCurrentUser = cache(
  async function getCurrentUser(): Promise<SafeUser | null> {
    const sessionId = await getSessionIdFromCookie();
    if (!sessionId) return null;

    // Session còn hạn + thông tin user trong cùng 1 query.
    const user = await getSafeUserBySessionId(sessionId);
    if (!user || !user.is_active || user.employment_status !== "ACTIVE") {
      return null;
    }

    return user;
  },
);

/**
 * Bắt buộc người dùng phải đăng nhập để truy cập
 * Nếu chưa đăng nhập -> chuyển về /login kèm trang đang mở để đăng nhập xong quay lại
 */
export async function requireAuth(): Promise<SafeUser> {
  const user = await getCurrentUser();
  if (!user) {
    redirect(loginUrlFor((await headers()).get(REQUEST_PATH_HEADER)));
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
    targetUser.team_id &&
    getLedTeamIds(currentUser).includes(targetUser.team_id)
  ) {
    return true;
  }

  // Quản lý trực tiếp duyệt đơn theo manager_id kể cả khác phòng ban/team, nên phải mở
  // được đơn đó. Chỉ áp dụng cho từng đơn; danh sách và báo cáo vẫn theo buildReportDataScope.
  if (
    targetUser.manager_id === currentUser.id &&
    (hasRole(currentUser, "MANAGER") || hasRole(currentUser, "TEAM_LEAD"))
  ) {
    return true;
  }

  // STAFF không được xem dữ liệu nhân viên khác.
  return false;
}
