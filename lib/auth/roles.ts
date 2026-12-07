import { UserRole } from "@/lib/types/user";

/** All authenticated business roles, including ADMIN, can access request modules. */
export function canAccessRequestModules(_role: UserRole): boolean {
  return true;
}

/** Roles with personal request lists and request creation. */
export function canSubmitPersonalRequests(role: UserRole): boolean {
  return (
    role === "STAFF" ||
    role === "TEAM_LEAD" ||
    role === "MANAGER" ||
    role === "ACCOUNTANT" ||
    role === "DIRECTOR" ||
    role === "ADMIN" ||
    role === "SECURITY"
  );
}

/** Manager, Director, and ADMIN can act on leave approvals. */
export function canApproveWorkflowRequests(role: UserRole): boolean {
  return role === "MANAGER" || role === "DIRECTOR" || role === "ADMIN";
}

/** Manager, Director, and ADMIN can open the out-office approval queue. */
export function canApproveOutOfficeRequests(role: UserRole): boolean {
  return role === "MANAGER" || role === "DIRECTOR" || role === "ADMIN";
}

/** Security and ADMIN can confirm actual departure, except for their own requests. */
export function canConfirmOutOfficeDepartures(role: UserRole): boolean {
  return role === "SECURITY" || role === "ADMIN";
}

/** Accountants and ADMIN can confirm return, except for their own requests. */
export function canConfirmOutOfficeReturns(role: UserRole): boolean {
  return role === "ACCOUNTANT" || role === "ADMIN";
}

/** Accountant can cancel completed requests of other employees (keeps an audit trail). */
export function canCancelCompletedRequests(role: UserRole): boolean {
  return role === "ACCOUNTANT";
}

/** Director, Accountant, and ADMIN can view the whole company. */
export function canViewAllRequests(role: UserRole): boolean {
  return role === "DIRECTOR" || role === "ACCOUNTANT" || role === "ADMIN";
}

export function canViewRequestScope(role: UserRole): boolean {
  return role === "TEAM_LEAD" || role === "MANAGER" || canViewAllRequests(role);
}

/** ADMIN can manage holidays. */
export function canManageHolidays(role: UserRole): boolean {
  return role === "ADMIN";
}
