import { formatIsoDateRangeVN, formatIsoDateVN } from "@/lib/date-time";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import { needsDirectorDecision } from "@/lib/notifications/request-rules";
import type {
  LeaveInfo,
  NotificationContent,
  NotificationDetails,
  NotificationTemplate,
  OutOfficeInfo,
  TemplateTable,
} from "@/lib/notifications/types";

const MAX_REASON_BODY_LENGTH = 200;

const leaveUrl = ({ id }: LeaveInfo) => `/leave/${id}`;
const outOfficeUrl = ({ id }: OutOfficeInfo) => `/out-office/${id}`;

/** Thiếu lý do là lỗi của nơi gọi: báo lỗi thay vì gửi chữ "undefined" cho người dùng. */
function requireReason({ reason }: NotificationDetails): string {
  if (reason === undefined) throw new Error("Thông báo hủy đơn thiếu lý do.");
  return reason;
}

const cancelReasonBody = (details: NotificationDetails) =>
  `Lý do: ${requireReason(details)}`.slice(0, MAX_REASON_BODY_LENGTH);

/* ---------- Đơn nghỉ phép ---------- */

/** Ví dụ: "1,5 ngày (Ngày đầu nghỉ buổi chiều), 01/12/2026 – 02/12/2026". */
function leaveDetail(request: LeaveInfo): string {
  const { start_date, end_date, start_day_part, end_day_part } = request;
  const duration = String(request.duration_days).replace(".", ",");
  const leavePeriod = formatLeavePeriod(start_date, end_date, start_day_part, end_day_part);
  return `${duration} ngày (${leavePeriod}), ${formatIsoDateRangeVN(start_date, end_date, " – ")}`;
}

function leaveApprovalText(request: LeaveInfo): { title: string; body: string } {
  if (request.status === "APPROVED_BY_LEAD") {
    return {
      title: "Đơn nghỉ phép chờ Giám đốc duyệt",
      body: "Trưởng phòng đã duyệt cấp 1; đơn nghỉ phép cần Giám đốc duyệt cấp cuối.",
    };
  }
  if (needsDirectorDecision(request)) {
    return {
      title: "Đơn nghỉ phép cần Giám đốc duyệt",
      body: "Đơn cần Giám đốc duyệt theo số ngày nghỉ hoặc tổng ngày nghỉ trong tháng; Giám đốc có thể duyệt trực tiếp.",
    };
  }
  if (request.status === "PENDING" && request.employee_roles.includes("DIRECTOR")) {
    return {
      title: "Đơn nghỉ phép của Giám đốc cần duyệt",
      body: "Vui lòng xử lý đơn được gán trong manager_id; quyết định của bạn hoàn tất luồng duyệt.",
    };
  }
  return {
    title: "Có đơn nghỉ phép cần duyệt",
    body: "Một nhân viên vừa gửi đơn nghỉ phép mới.",
  };
}

function renderLeaveApproval(request: LeaveInfo): NotificationContent {
  const text = leaveApprovalText(request);
  const url = leaveUrl(request);
  if (!request.is_revision) return { ...text, url };
  return {
    title: `[Đơn cập nhật] ${text.title}`,
    body: "Đơn đã duyệt trước đó vừa được người nộp cập nhật và cần duyệt lại.",
    url,
  };
}

const leaveStatus = (title: string, body: string): NotificationTemplate<LeaveInfo> => ({
  type: "LEAVE_STATUS",
  render: (request) => ({ title, body, url: leaveUrl(request) }),
});

const leaveTeam = (
  title: (name: string) => string,
  overrides: { body?: (detail: string) => string; url?: string } = {},
): NotificationTemplate<LeaveInfo> => ({
  type: "LEAVE_TEAM",
  render: (request) => {
    const detail = leaveDetail(request);
    return {
      title: title(request.full_name),
      body: overrides.body?.(detail) ?? detail,
      url: overrides.url ?? leaveUrl(request),
    };
  },
});

export const LEAVE_TEMPLATES: TemplateTable<"LEAVE"> = {
  APPROVERS_REVIEW_NEEDED: { type: "LEAVE_APPROVAL", render: renderLeaveApproval },
  DIRECTORS_NEW_REQUEST: {
    type: "LEAVE_CREATED",
    render: (request) => ({
      title: `${request.full_name} vừa tạo đơn nghỉ phép`,
      body: leaveDetail(request),
      url: leaveUrl(request),
    }),
  },
  REQUESTER_WAITING_FOR_DOC: leaveStatus(
    "Đơn nghỉ phép đã được duyệt",
    "Nộp giấy đã ký để hoàn tất đơn.",
  ),
  REQUESTER_COMPLETED: leaveStatus(
    "Đơn nghỉ phép đã được duyệt",
    "Đơn đã được ký duyệt đầy đủ. Mở chi tiết để xem đơn đã ký.",
  ),
  REQUESTER_APPROVED_BY_LEAD: leaveStatus(
    "Đơn nghỉ phép đã qua cấp 1",
    "Đơn đang chờ Giám đốc duyệt cấp cuối.",
  ),
  REQUESTER_REJECTED: leaveStatus(
    "Đơn nghỉ phép bị từ chối",
    "Mở chi tiết đơn để xem lý do từ chối.",
  ),
  REQUESTER_REVISION_REJECTED: leaveStatus(
    "Bản cập nhật đơn nghỉ phép bị từ chối",
    "Đơn được giữ nguyên như bản đã duyệt trước đó. Mở chi tiết để xem lý do.",
  ),
  REQUESTER_CANCELLED_BY_ACCOUNTANT: {
    type: "LEAVE_STATUS",
    render: (request, details) => ({
      title: "Đơn nghỉ phép đã bị Kế toán huỷ",
      body: cancelReasonBody(details),
      url: leaveUrl(request),
    }),
  },
  TEAM_LEADS_CREATED: leaveTeam((name) => `${name} vừa tạo đơn nghỉ phép`),
  TEAM_LEADS_UPDATED: leaveTeam((name) => `${name} vừa cập nhật đơn nghỉ phép`),
  // Nhân viên hủy đơn chờ duyệt = xoá hẳn đơn, không còn trang chi tiết để mở.
  TEAM_LEADS_CANCELLED_BY_EMPLOYEE: leaveTeam((name) => `${name} đã hủy đơn nghỉ phép`, {
    url: "/",
  }),
  TEAM_LEADS_REVISION_CANCELLED: leaveTeam(
    (name) => `${name} đã hủy bản cập nhật đơn nghỉ phép`,
    { body: (detail) => `Giữ nguyên đơn đã duyệt: ${detail}` },
  ),
  TEAM_LEADS_CANCELLED_BY_ACCOUNTANT: leaveTeam(
    (name) => `Đơn nghỉ phép của ${name} đã bị Kế toán hủy`,
  ),
};

/* ---------- Đơn ra ngoài / đi muộn / về sớm ---------- */

const isEarlyDeparture = (request: OutOfficeInfo) => request.request_kind === "EARLY_DEPARTURE";

function outOfficeLabel({ request_kind }: OutOfficeInfo): string {
  if (request_kind === "LATE_ARRIVAL") return "khai báo đi muộn";
  if (request_kind === "EARLY_DEPARTURE") return "đơn về sớm";
  return "đơn ra ngoài";
}

const capitalize = (text: string) => `${text.charAt(0).toUpperCase()}${text.slice(1)}`;

/** Ví dụ: "09:00–11:30, 01/12/2026". */
const outOfficeDetail = (request: OutOfficeInfo) =>
  `${request.start_time}–${request.end_time}, ${formatIsoDateVN(request.request_date)}`;

const teamLeadCancelBody = (request: OutOfficeInfo, details: NotificationDetails) =>
  `${outOfficeDetail(request)}. Lý do: ${requireReason(details)}`.slice(
    0,
    MAX_REASON_BODY_LENGTH,
  );

const outOfficeTeam = (
  title: (name: string, label: string) => string,
  url?: string,
): NotificationTemplate<OutOfficeInfo> => ({
  type: "OUT_OFFICE_TEAM",
  render: (request) => ({
    title: title(request.full_name, outOfficeLabel(request)),
    body: outOfficeDetail(request),
    url: url ?? outOfficeUrl(request),
  }),
});

/** Nội dung cố định, không phụ thuộc thông tin đơn. */
const outOfficeStatic = (
  type: string,
  title: string,
  body: string,
): NotificationTemplate<OutOfficeInfo> => ({
  type,
  render: (request) => ({ title, body, url: outOfficeUrl(request) }),
});

export const OUT_OFFICE_TEMPLATES: TemplateTable<"OUT_OFFICE"> = {
  APPROVERS_REVIEW_NEEDED: outOfficeStatic(
    "OUT_OFFICE_APPROVAL",
    "Có đơn ra ngoài cần duyệt",
    "Có đơn xin ra ngoài mới cần bạn duyệt.",
  ),
  DIRECTORS_NEW_REQUEST: {
    type: "OUT_OFFICE_CREATED",
    render: (request) => ({
      title: `${request.full_name} vừa tạo đơn ra ngoài`,
      body: outOfficeDetail(request),
      url: outOfficeUrl(request),
    }),
  },
  REQUESTER_APPROVED: {
    type: "OUT_OFFICE_STATUS",
    render: (request) => ({
      title: isEarlyDeparture(request)
        ? "Đơn về sớm đã được duyệt"
        : "Đơn ra ngoài đã được duyệt",
      body: isEarlyDeparture(request)
        ? "Khi rời công ty, xuất trình đơn cho Bảo vệ xác nhận giờ thực tế."
        : "Khi bắt đầu ra, hãy xuất trình đơn cho Bảo vệ để ghi nhận giờ thực tế. Kế toán xác nhận khi bạn quay lại.",
      url: outOfficeUrl(request),
    }),
  },
  REQUESTER_COMPLETED: {
    type: "OUT_OFFICE_STATUS",
    render: (request) => ({
      title: isEarlyDeparture(request) ? "Đơn về sớm đã hoàn tất" : "Đơn ra ngoài đã hoàn tất",
      body: isEarlyDeparture(request)
        ? "Bảo vệ đã xác nhận thời điểm bạn rời công ty."
        : "Kế toán đã xác nhận bạn quay lại làm việc.",
      url: outOfficeUrl(request),
    }),
  },
  REQUESTER_REJECTED: outOfficeStatic(
    "OUT_OFFICE_STATUS",
    "Đơn ra ngoài bị từ chối",
    "Mở chi tiết đơn để xem lý do từ chối.",
  ),
  REQUESTER_CANCELLED_BY_ACCOUNTANT: {
    type: "OUT_OFFICE_STATUS",
    render: (request, details) => ({
      title: "Đơn ra ngoài đã bị Kế toán huỷ",
      body: cancelReasonBody(details),
      url: outOfficeUrl(request),
    }),
  },
  REQUESTER_CANCELLED_BY_TEAM_LEAD: {
    type: "OUT_OFFICE_STATUS",
    render: (request, details) => ({
      title: `${capitalize(outOfficeLabel(request))} của bạn đã bị Trưởng nhóm hủy`,
      body: teamLeadCancelBody(request, details),
      url: outOfficeUrl(request),
    }),
  },
  OTHERS_CANCELLED_BY_TEAM_LEAD: {
    type: "OUT_OFFICE_CHANGED",
    render: (request, details) => ({
      title: `${request.actor_name || "Trưởng nhóm"} đã hủy ${outOfficeLabel(request)} của ${request.full_name}`,
      body: teamLeadCancelBody(request, details),
      url: outOfficeUrl(request),
    }),
  },
  OTHERS_EARLY_DEPARTURE_CANCELLED: {
    type: "OUT_OFFICE_CHANGED",
    render: (request) => ({
      title: `${request.full_name} đã hủy đơn về sớm`,
      body: `Đơn về sớm từ ${request.start_time}, ${formatIsoDateVN(request.request_date)} không còn hiệu lực.`,
      url: outOfficeUrl(request),
    }),
  },
  OTHERS_EARLY_DEPARTURE_CONVERTED: {
    type: "OUT_OFFICE_CHANGED",
    render: (request) => ({
      title: `${request.full_name} đổi đơn về sớm thành đơn ra ngoài`,
      body: `Ra ngoài ${outOfficeDetail(request)}; đơn về sớm cũ hết hiệu lực, đơn ra ngoài đang chờ duyệt lại.`,
      url: outOfficeUrl(request),
    }),
  },
  MANAGER_LATE_ARRIVAL: {
    type: "OUT_OFFICE_LATE_ARRIVAL",
    render: (request) => ({
      title: `${request.full_name} khai báo đi muộn`,
      body: `Giờ đến làm ${request.end_time}, ngày ${formatIsoDateVN(request.request_date)}. Chỉ để nắm thông tin, không cần duyệt.`,
      url: outOfficeUrl(request),
    }),
  },
  SECURITY_DEPARTURE_NEEDED: outOfficeStatic(
    "OUT_OFFICE_DEPARTURE_CONFIRMATION",
    "Đơn ra ngoài chờ Bảo vệ xác nhận",
    "Đơn đã được duyệt; vui lòng ghi nhận thời điểm nhân viên thực tế bắt đầu ra ngoài.",
  ),
  ACCOUNTANTS_RETURN_NEEDED: outOfficeStatic(
    "OUT_OFFICE_RETURN_CONFIRMATION",
    "Đơn ra ngoài chờ Kế toán xác nhận đã về",
    "Bảo vệ đã xác nhận nhân viên bắt đầu ra ngoài; vui lòng xác nhận khi nhân viên quay lại làm việc.",
  ),
  ACCOUNTANTS_RETURN_PHOTO: {
    type: "OUT_OFFICE_RETURN_PHOTO",
    render: (request, { warning }) => ({
      title: "Nhân viên đã tải ảnh xác nhận về",
      body: warning
        ? `${request.full_name} đã tải ảnh Timemark. Lưu ý: ${warning}`
        : `${request.full_name} đã tải ảnh Timemark; đơn ra ngoài đã tự hoàn tất.`,
      url: outOfficeUrl(request),
    }),
  },
  TEAM_LEADS_CREATED: outOfficeTeam((name, label) => `${name} vừa tạo ${label}`),
  TEAM_LEADS_UPDATED: outOfficeTeam((name, label) => `${name} vừa cập nhật ${label}`),
  // Đơn đã bị xoá hẳn, không còn trang chi tiết để mở.
  TEAM_LEADS_CANCELLED_BY_EMPLOYEE: outOfficeTeam((name, label) => `${name} đã hủy ${label}`, "/"),
  TEAM_LEADS_REVISION_CANCELLED: outOfficeTeam(
    (name, label) => `${name} đã hủy bản cập nhật ${label}`,
  ),
  TEAM_LEADS_CANCELLED_BY_ACCOUNTANT: outOfficeTeam(
    (name, label) => `${capitalize(label)} của ${name} đã bị Kế toán hủy`,
  ),
};

/* ---------- Cron nhắc đơn chờ hơn 24 giờ (type REMINDER) ---------- */

export const REMINDER_TEMPLATES = {
  leaveApproval: (requestId: string, status: string): NotificationContent => ({
    title: "Đơn nghỉ phép đang chờ xử lý",
    body:
      status === "APPROVED_BY_LEAD"
        ? "Đơn đã chờ Giám đốc duyệt hơn 24 giờ."
        : "Đơn nghỉ phép đang chờ duyệt hơn 24 giờ.",
    url: `/leave/${requestId}`,
  }),
  outOfficeApproval: (requestId: string): NotificationContent => ({
    title: "Đơn ra ngoài đang chờ xử lý",
    body: "Đơn xin ra ngoài đang chờ duyệt hơn 24 giờ.",
    url: `/out-office/${requestId}`,
  }),
  returnConfirmation: (requestId: string): NotificationContent => ({
    title: "Đơn ra ngoài chờ xác nhận đã về",
    body: "Đơn đã được duyệt và đang chờ xác nhận nhân viên quay lại hơn 24 giờ.",
    url: `/out-office/${requestId}`,
  }),
};
