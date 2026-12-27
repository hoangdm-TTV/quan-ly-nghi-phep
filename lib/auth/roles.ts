import { SafeUser, UserRole } from "@/lib/types/user";

export type RoleSubject = UserRole | Pick<SafeUser, "role" | "roles">;

export function hasRole(subject: RoleSubject, role: UserRole): boolean {
  if (typeof subject === "string") return subject === role;
  return subject.roles.includes(role);
}

/** Các team TEAM_LEAD phụ trách; rỗng nếu không có vai trò TEAM_LEAD. */
export function getLedTeamIds(
  user: Pick<SafeUser, "role" | "roles" | "led_team_ids">,
): string[] {
  if (!hasRole(user, "TEAM_LEAD")) return [];
  return user.led_team_ids ?? [];
}

/** All authenticated business roles, including ADMIN, can access request modules. */
export function canAccessRequestModules(_role: RoleSubject): boolean {
  return true;
}

/** Roles with personal request lists and request creation. */
export function canSubmitPersonalRequests(_role: RoleSubject): boolean {
  return true;
}

/** Manager, Director, and ADMIN can act on leave approvals. */
export function canApproveWorkflowRequests(role: RoleSubject): boolean {
  return (
    hasRole(role, "MANAGER") ||
    hasRole(role, "DIRECTOR") ||
    hasRole(role, "ADMIN")
  );
}

/** Team Lead, Manager, Director, and ADMIN can open the out-office approval queue. */
export function canApproveOutOfficeRequests(role: RoleSubject): boolean {
  return (
    hasRole(role, "TEAM_LEAD") ||
    hasRole(role, "MANAGER") ||
    hasRole(role, "DIRECTOR") ||
    hasRole(role, "ADMIN")
  );
}

/** Security and ADMIN can confirm actual departure, except for their own requests. */
export function canConfirmOutOfficeDepartures(role: RoleSubject): boolean {
  return hasRole(role, "SECURITY") || hasRole(role, "ADMIN");
}

/** Accountants and ADMIN can confirm return, except for their own requests. */
export function canConfirmOutOfficeReturns(role: RoleSubject): boolean {
  return hasRole(role, "ACCOUNTANT") || hasRole(role, "ADMIN");
}

/** Accountant can cancel completed requests of other employees (keeps an audit trail). */
export function canCancelCompletedRequests(role: RoleSubject): boolean {
  return hasRole(role, "ACCOUNTANT");
}

/** Director, Accountant, and ADMIN can view the whole company. */
export function canViewAllRequests(role: RoleSubject): boolean {
  return (
    hasRole(role, "DIRECTOR") ||
    hasRole(role, "ACCOUNTANT") ||
    hasRole(role, "ADMIN")
  );
}

export function canViewRequestScope(role: RoleSubject): boolean {
  return (
    hasRole(role, "TEAM_LEAD") ||
    hasRole(role, "MANAGER") ||
    canViewAllRequests(role)
  );
}

/** Mở ngoại lệ báo trước: Giám đốc (giao diện chỉ ghi "Giám đốc"), Admin dùng được ngầm. */
export function canManageLeaveNoticeExceptions(role: RoleSubject): boolean {
  return hasRole(role, "DIRECTOR") || hasRole(role, "ADMIN");
}

/** ADMIN can manage holidays. */
export function canManageHolidays(role: RoleSubject): boolean {
  return hasRole(role, "ADMIN");
}

/** Xem bảng công toàn công ty; các vai trò khác chỉ xem được của chính mình. */
export function canViewCompanyTimesheets(role: RoleSubject): boolean {
  return (
    hasRole(role, "DIRECTOR") ||
    hasRole(role, "ACCOUNTANT") ||
    hasRole(role, "ADMIN")
  );
}

/** Đặt link Google Sheet và giờ đồng bộ bảng công. */
export function canConfigureTimesheetSync(role: RoleSubject): boolean {
  return hasRole(role, "ADMIN");
}

/** Tải lên, đồng bộ, chốt và xoá bảng công. */
export function canManageTimesheets(role: RoleSubject): boolean {
  return hasRole(role, "ACCOUNTANT") || hasRole(role, "ADMIN");
}
