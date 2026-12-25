import type { LeaveInfo } from "@/lib/notifications/types";

/** Đơn của nhân viên (không phải Giám đốc) đang chờ và cần Giám đốc quyết định. */
export function needsDirectorDecision(
  request: Pick<LeaveInfo, "status" | "requires_director_approval" | "employee_roles">,
): boolean {
  return (
    request.status === "PENDING" &&
    request.requires_director_approval &&
    !request.employee_roles.includes("DIRECTOR")
  );
}
