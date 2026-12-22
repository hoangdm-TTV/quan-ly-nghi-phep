import { SafeUser } from "@/lib/types/user";
import { getLedTeamIds, hasRole } from "@/lib/auth/roles";

export type OutOfficeStatus = "PENDING" | "APPROVED" | "RECORDED" | "REJECTED" | "COMPLETED" | "CANCELLED";
export type OutOfficeRequestKind = "OUTING" | "LATE_ARRIVAL" | "EARLY_DEPARTURE";
export type OutOfficeReasonType = "WORK" | "PERSONAL" | "NOT_APPLICABLE";
export type OutOfficeEvaluation = {
  allowed: boolean;
  reason?: string;
  nextStatus?: OutOfficeStatus;
  action?: "APPROVED_LEAD" | "APPROVED_DIRECTOR" | "APPROVED_ADMIN" | "REJECTED";
};

/** Team Lead/Manager duyệt theo phạm vi trực tiếp; Director và ADMIN có thể duyệt đè. */
export function evaluateOutOfficeApproval(
  approver: SafeUser,
  applicant: SafeUser,
  currentStatus: OutOfficeStatus,
): OutOfficeEvaluation {
  if (approver.id === applicant.id) {
    return { allowed: false, reason: "Bạn không được phép tự phê duyệt đơn ra ngoài của chính mình." };
  }
  if (currentStatus === "PENDING") {
    if (hasRole(approver, "ADMIN")) {
      return {
        allowed: true,
        nextStatus: "APPROVED",
        action: "APPROVED_ADMIN",
      };
    }
    if (hasRole(approver, "DIRECTOR")) {
      return {
        allowed: true,
        nextStatus: "APPROVED",
        action: "APPROVED_DIRECTOR",
      };
    }
    if (hasRole(approver, "TEAM_LEAD")) {
      const isDirectReport = applicant.manager_id === approver.id;
      const isSameTeam =
        Boolean(applicant.team_id) &&
        getLedTeamIds(approver).includes(applicant.team_id as string);
      if (!isDirectReport && !isSameTeam) {
        return { allowed: false, reason: "Đơn này không thuộc team do bạn phụ trách." };
      }
    } else if (applicant.manager_id !== approver.id) {
      return { allowed: false, reason: "Đơn này không được gán cho bạn phê duyệt." };
    }
    return {
      allowed: true,
      nextStatus: "APPROVED",
      action: "APPROVED_LEAD",
    };
  }
  return { allowed: false, reason: `Đơn đang ở trạng thái "${currentStatus}", không thể thực hiện phê duyệt.` };
}

export function evaluateOutOfficeRejection(
  approver: SafeUser,
  applicant: SafeUser,
  currentStatus: OutOfficeStatus,
): { allowed: boolean; reason?: string } {
  if (approver.id === applicant.id) {
    return { allowed: false, reason: "Bạn không thể từ chối đơn của chính mình." };
  }
  if (hasRole(approver, "ADMIN") || hasRole(approver, "DIRECTOR")) {
    return currentStatus === "PENDING"
      ? { allowed: true }
      : { allowed: false, reason: `Không thể từ chối đơn đang ở trạng thái "${currentStatus}".` };
  }
  if (hasRole(approver, "TEAM_LEAD")) {
    const isDirectReport = applicant.manager_id === approver.id;
    const isSameTeam =
      Boolean(applicant.team_id) &&
      getLedTeamIds(approver).includes(applicant.team_id as string);
    if (
      currentStatus === "PENDING" &&
      !isDirectReport &&
      !isSameTeam
    ) {
      return { allowed: false, reason: "Đơn này không thuộc team do bạn phụ trách." };
    }
    return currentStatus === "PENDING"
      ? { allowed: true }
      : { allowed: false, reason: `Không thể từ chối đơn đang ở trạng thái "${currentStatus}".` };
  }
  if (currentStatus === "PENDING" && applicant.manager_id !== approver.id) {
    return { allowed: false, reason: "Đơn này không được gán cho bạn phê duyệt." };
  }
  if (currentStatus !== "PENDING") {
    return { allowed: false, reason: `Không thể từ chối đơn đang ở trạng thái "${currentStatus}".` };
  }
  return { allowed: true };
}

/**
 * Đơn về sớm đã duyệt nhưng Bảo vệ chưa xác nhận rời công ty: người nộp còn được
 * hủy đơn hoặc đổi sang đơn ra ngoài (đơn quay về Chờ duyệt, phải duyệt lại).
 */
export function canChangeApprovedEarlyDeparture(
  userId: string,
  request: {
    employee_id: string;
    status: string;
    request_kind: string;
    actual_departure_at?: Date | string | null;
  },
): boolean {
  return (
    request.employee_id === userId &&
    request.request_kind === "EARLY_DEPARTURE" &&
    request.status === "APPROVED" &&
    !request.actual_departure_at
  );
}

/** Trạng thái Trưởng nhóm còn hủy được (đơn Hoàn tất chỉ Kế toán hủy). */
const TEAM_LEAD_CANCELLABLE_STATUSES = ["PENDING", "APPROVED", "RECORDED"];

/**
 * Trưởng nhóm hủy đơn ra ngoài / đi muộn / về sớm của thành viên team mình phụ trách
 * (hoặc người có mình là quản lý trực tiếp), khi đơn chưa hoàn tất.
 */
export function canTeamLeadCancelOutOffice(
  user: SafeUser,
  applicant: Pick<SafeUser, "id" | "manager_id" | "team_id">,
  status: string,
): boolean {
  if (!hasRole(user, "TEAM_LEAD") || user.id === applicant.id) return false;
  if (!TEAM_LEAD_CANCELLABLE_STATUSES.includes(status)) return false;
  return (
    applicant.manager_id === user.id ||
    (Boolean(applicant.team_id) &&
      getLedTeamIds(user).includes(applicant.team_id as string))
  );
}
