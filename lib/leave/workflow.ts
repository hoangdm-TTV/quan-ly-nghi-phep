import { SafeUser } from "@/lib/types/user";
import { hasRole } from "@/lib/auth/roles";

export type LeaveStatus =
  | "PENDING"
  | "APPROVED_BY_LEAD"
  | "WAITING_FOR_DOC"
  | "COMPLETED"
  | "REJECTED"
  | "CANCELLED";

/** Hằng trạng thái đơn nghỉ: kiểu buộc phải đủ và đúng mọi giá trị của LeaveStatus. */
export const LEAVE_STATUS: { readonly [Status in LeaveStatus]: Status } = {
  PENDING: "PENDING",
  APPROVED_BY_LEAD: "APPROVED_BY_LEAD",
  WAITING_FOR_DOC: "WAITING_FOR_DOC",
  COMPLETED: "COMPLETED",
  REJECTED: "REJECTED",
  CANCELLED: "CANCELLED",
};

/** Còn trong luồng duyệt. */
export const IN_REVIEW_LEAVE_STATUSES: readonly LeaveStatus[] = [
  LEAVE_STATUS.PENDING,
  LEAVE_STATUS.APPROVED_BY_LEAD,
];

/** Đã duyệt xong: tính là ngày phép đã dùng, người nộp có thể gửi cập nhật để duyệt lại. */
export const APPROVED_LEAVE_STATUSES: readonly LeaveStatus[] = [
  LEAVE_STATUS.WAITING_FOR_DOC,
  LEAVE_STATUS.COMPLETED,
];

/** Không còn hiệu lực: không chiếm ngày nghỉ. */
export const INACTIVE_LEAVE_STATUSES: readonly LeaveStatus[] = [
  LEAVE_STATUS.REJECTED,
  LEAVE_STATUS.CANCELLED,
];

export type ApprovalAction =
  | "APPROVED_LEAD"
  | "APPROVED_DIRECTOR"
  | "APPROVED_ADMIN"
  | "REJECTED";

export interface WorkflowEvaluation {
  allowed: boolean;
  reason?: string;
  nextStatus?: LeaveStatus;
  action?: ApprovalAction;
}

/**
 * Các đơn cần Giám đốc theo quy tắc ngày nghỉ hoặc tổng tháng: Manager có thể
 * duyệt cấp 1 rồi chuyển Giám đốc. Giám đốc duyệt trực tiếp được mọi đơn PENDING
 * của nhân viên (kể cả đơn không cần Giám đốc), đơn hoàn tất ngay.
 * Đơn của chính Giám đốc do manager_id duyệt một lần.
 */
export function evaluateLeaveApproval(
  approver: SafeUser,
  applicant: SafeUser,
  currentStatus: LeaveStatus,
  requiresDirectorApproval: boolean,
  directorDirectApproval = false,
): WorkflowEvaluation {
  if (approver.id === applicant.id) {
    return {
      allowed: false,
      reason: "Bạn không được phép tự phê duyệt đơn nghỉ phép của chính mình.",
    };
  }

  if (hasRole(approver, "ADMIN")) {
    if (currentStatus !== "PENDING" && currentStatus !== "APPROVED_BY_LEAD") {
      return {
        allowed: false,
        reason: `Đơn đang ở trạng thái "${currentStatus}", không thể thực hiện phê duyệt tiếp.`,
      };
    }
    return {
      allowed: true,
      nextStatus: "WAITING_FOR_DOC",
      action: "APPROVED_ADMIN",
    };
  }

  if (currentStatus === "APPROVED_BY_LEAD") {
    if (!hasRole(approver, "DIRECTOR")) {
      return {
        allowed: false,
        reason: "Đơn đã qua cấp 1; chỉ Giám đốc được duyệt cấp cuối.",
      };
    }
    if (!requiresDirectorApproval) {
      return {
        allowed: false,
        reason: "Đơn này không yêu cầu bước duyệt cấp 2.",
      };
    }
    return {
      allowed: true,
      nextStatus: "WAITING_FOR_DOC",
      action: "APPROVED_DIRECTOR",
    };
  }

  if (currentStatus !== "PENDING") {
    return {
      allowed: false,
      reason: `Đơn đang ở trạng thái "${currentStatus}", không thể thực hiện phê duyệt tiếp.`,
    };
  }

  // Lưu ý: luồng duyệt xét MỌI vai trò của người nộp (`roles`), `role` chỉ để hiển thị.
  // Đổi quy tắc thì phải đổi cả hàng đợi SQL (getLeaveApprovalQueueWhere), thông báo
  // (lib/notifications/recipients.ts) và cron nhắc duyệt (lib/notifications/reminders.ts).
  // Giám đốc được duyệt đè Trưởng phòng với mọi đơn đang chờ duyệt (kể cả đơn
  // từ 1 ngày trở xuống); duyệt xong là hoàn tất luôn.
  if (hasRole(approver, "DIRECTOR") && !hasRole(applicant, "DIRECTOR")) {
    return {
      allowed: true,
      nextStatus: "WAITING_FOR_DOC",
      action: "APPROVED_DIRECTOR",
    };
  }

  if (applicant.manager_id !== approver.id) {
    return { allowed: false, reason: "Đơn này không được gán cho bạn phê duyệt." };
  }

  if (hasRole(approver, "MANAGER")) {
    return {
      allowed: true,
      nextStatus:
        hasRole(applicant, "DIRECTOR") || !requiresDirectorApproval
          ? "WAITING_FOR_DOC"
          : "APPROVED_BY_LEAD",
      action: "APPROVED_LEAD",
    };
  }

  if (
    hasRole(approver, "DIRECTOR") &&
    (directorDirectApproval || hasRole(applicant, "MANAGER") || hasRole(applicant, "DIRECTOR"))
  ) {
    return {
      allowed: true,
      nextStatus: "WAITING_FOR_DOC",
      action: "APPROVED_DIRECTOR",
    };
  }

  return {
    allowed: false,
    reason: "Chỉ Trưởng phòng hoặc Giám đốc được xử lý đơn nghỉ phép ở bước hiện tại.",
  };
}

/** Từ chối tuân theo cùng lượt và cùng thẩm quyền như phê duyệt. */
export function evaluateLeaveRejection(
  approver: SafeUser,
  applicant: SafeUser,
  currentStatus: LeaveStatus,
  requiresDirectorApproval: boolean,
  directorDirectApproval = false,
): { allowed: boolean; reason?: string } {
  const result = evaluateLeaveApproval(
    approver,
    applicant,
    currentStatus,
    requiresDirectorApproval,
    directorDirectApproval,
  );
  return result.allowed
    ? { allowed: true }
    : { allowed: false, reason: result.reason };
}
