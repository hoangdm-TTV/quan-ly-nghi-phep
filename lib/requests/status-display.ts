import type { LeaveStatus } from "@/lib/leave/workflow";
import type { OutOfficeRequestKind, OutOfficeStatus } from "@/lib/out-office/workflow";

export type StatusTone = "warning" | "info" | "special" | "success" | "danger" | "neutral";
export type StatusDisplay = { label: string; tone: StatusTone };

const LEAVE_STATUS: Record<LeaveStatus, StatusDisplay> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  APPROVED_BY_LEAD: { label: "Chờ Giám đốc duyệt", tone: "info" },
  WAITING_FOR_DOC: { label: "Chờ nộp giấy đã ký", tone: "special" },
  COMPLETED: { label: "Đã hoàn tất", tone: "success" },
  REJECTED: { label: "Đã từ chối", tone: "danger" },
  CANCELLED: { label: "Đã hủy", tone: "neutral" },
};

const OUT_OFFICE_STATUS: Record<OutOfficeStatus, StatusDisplay> = {
  PENDING: { label: "Chờ duyệt", tone: "warning" },
  APPROVED: { label: "Đã duyệt - Chờ xác nhận quy trình ra/về", tone: "info" },
  RECORDED: { label: "Đã ghi nhận - Không cần duyệt", tone: "special" },
  COMPLETED: { label: "Hoàn tất", tone: "success" },
  REJECTED: { label: "Đã từ chối", tone: "danger" },
  CANCELLED: { label: "Đã hủy", tone: "neutral" },
};

/** Trạng thái lạ (dữ liệu cũ) thì hiện nguyên mã thay vì làm hỏng trang. */
const unknownStatus = (status: string): StatusDisplay => ({ label: status, tone: "neutral" });

export function leaveStatusDisplay(status: LeaveStatus): StatusDisplay {
  return LEAVE_STATUS[status] ?? unknownStatus(status);
}

export function outOfficeStatusDisplay(
  status: OutOfficeStatus,
  requestKind: OutOfficeRequestKind = "OUTING",
): StatusDisplay {
  if (status === "APPROVED" && requestKind === "EARLY_DEPARTURE") {
    return { label: "Đã duyệt - Chờ Bảo vệ xác nhận rời công ty", tone: "info" };
  }
  return OUT_OFFICE_STATUS[status] ?? unknownStatus(status);
}
