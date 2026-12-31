import { query } from "@/lib/db/pool";
import type { SafeUser, UserRole } from "@/lib/types/user";
import { canAccessUserData } from "@/lib/auth/permissions";
import { canConfirmOutOfficeDepartures, hasRole } from "@/lib/auth/roles";
import type { OutOfficeDetail } from "./types";

/** Admin, Kế toán khác người nộp, hoặc người duyệt đơn khi người nộp là Kế toán duy nhất. */
async function canConfirmOutOfficeReturn(
  user: SafeUser,
  request: Pick<OutOfficeDetail, "id" | "employee_id" | "approver_id" | "status" | "request_kind">,
  applicantRoles: UserRole[],
): Promise<boolean> {
  if (request.status !== "APPROVED" || request.request_kind !== "OUTING") return false;
  const departure = await query<{ confirmed: boolean }>(
    "SELECT request_kind = 'OUTING' AND actual_departure_at IS NOT NULL AS confirmed FROM out_office_requests WHERE id = $1",
    [request.id],
  );
  if (!departure.rows[0]?.confirmed) return false;
  if (hasRole(user, "ADMIN")) return user.id !== request.employee_id;
  if (hasRole(user, "ACCOUNTANT")) return user.id !== request.employee_id;
  if (
    (!hasRole(user, "MANAGER") && !hasRole(user, "DIRECTOR")) ||
    !applicantRoles.includes("ACCOUNTANT") ||
    request.approver_id !== user.id
  ) {
    return false;
  }

  const result = await query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
       FROM users
      WHERE 'ACCOUNTANT' = ANY(roles)
        AND is_active = TRUE
        AND employment_status = 'ACTIVE'`,
  );
  return Number(result.rows[0]?.count || 0) === 1;
}

/**
 * Quyền xem đơn ra ngoài, dùng chung cho trang chi tiết và trang in:
 * chủ đơn, quản lý trong phạm vi và người đang được xác nhận ra/về.
 */
export async function getOutOfficeViewAccess(
  user: SafeUser,
  request: OutOfficeDetail,
  applicant: SafeUser,
) {
  const isOwner = user.id === request.employee_id;
  const hasManagerialAccess = canAccessUserData(user, applicant);
  const canConfirmReturn =
    request.status === "APPROVED" &&
    Boolean(request.actual_departure_at) &&
    (await canConfirmOutOfficeReturn(user, request, applicant.roles));
  const canConfirmDeparture =
    canConfirmOutOfficeDepartures(user) &&
    !isOwner &&
    request.status === "APPROVED" &&
    !request.actual_departure_at;
  return {
    isOwner,
    hasManagerialAccess,
    canConfirmReturn,
    canConfirmDeparture,
    canView: isOwner || hasManagerialAccess || canConfirmReturn || canConfirmDeparture,
  };
}
