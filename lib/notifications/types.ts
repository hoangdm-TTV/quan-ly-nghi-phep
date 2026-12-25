import type { LeavePeriod } from "@/lib/leave/day-part";

export type NotificationRequestType = "LEAVE" | "OUT_OFFICE";

/** Sự kiện báo Trưởng nhóm cùng team với nhân viên. */
type TeamLeadEvent =
  | "CREATED"
  | "UPDATED"
  | "CANCELLED_BY_EMPLOYEE"
  | "REVISION_CANCELLED"
  | "CANCELLED_BY_ACCOUNTANT";

/** Kết quả đơn nghỉ phép báo cho người nộp. */
type LeaveRequesterStatus =
  | "WAITING_FOR_DOC"
  | "APPROVED_BY_LEAD"
  | "COMPLETED"
  | "REJECTED"
  | "REVISION_REJECTED";

/** Kết quả đơn ra ngoài báo cho người nộp. */
type OutOfficeRequesterStatus = "APPROVED" | "COMPLETED" | "REJECTED";

/** Tiền tố trong tên sự kiện là nhóm người nhận. */
type CommonEvent =
  | "APPROVERS_REVIEW_NEEDED"
  | "DIRECTORS_NEW_REQUEST"
  | "REQUESTER_CANCELLED_BY_ACCOUNTANT"
  | `TEAM_LEADS_${TeamLeadEvent}`;

export type LeaveEvent = CommonEvent | `REQUESTER_${LeaveRequesterStatus}`;

export type OutOfficeEvent =
  | CommonEvent
  | `REQUESTER_${OutOfficeRequesterStatus}`
  | "REQUESTER_CANCELLED_BY_TEAM_LEAD"
  | "OTHERS_CANCELLED_BY_TEAM_LEAD"
  | "OTHERS_EARLY_DEPARTURE_CANCELLED"
  | "OTHERS_EARLY_DEPARTURE_CONVERTED"
  | "MANAGER_LATE_ARRIVAL"
  | "SECURITY_DEPARTURE_NEEDED"
  | "ACCOUNTANTS_RETURN_NEEDED"
  | "ACCOUNTANTS_RETURN_PHOTO";

type RequestInfo = {
  id: string;
  employee_id: string;
  employee_roles: string[];
  full_name: string;
  manager_id: string | null;
  status: string;
};

export type LeaveInfo = RequestInfo & {
  requires_director_approval: boolean;
  /** Đơn đã duyệt, vừa được sửa và đang chờ duyệt lại. */
  is_revision: boolean;
  duration_days: number;
  start_date: string;
  end_date: string;
  start_day_part: LeavePeriod;
  end_day_part: LeavePeriod;
};

export type OutOfficeInfo = RequestInfo & {
  approver_id: string | null;
  /** Tên người thực hiện thao tác, null nếu nơi gọi không truyền actorId. */
  actor_name: string | null;
  request_kind: string;
  request_date: string;
  start_time: string;
  end_time: string;
  has_departed: boolean;
  return_method: string | null;
};

type RequestTypeMap = {
  LEAVE: { event: LeaveEvent; info: LeaveInfo };
  OUT_OFFICE: { event: OutOfficeEvent; info: OutOfficeInfo };
};
export type EventsOf<T extends NotificationRequestType> = RequestTypeMap[T]["event"];
export type RequestInfoOf<T extends NotificationRequestType> = RequestTypeMap[T]["info"];

/** Dữ liệu của lần thao tác, không đọc lại được từ đơn. */
export type NotificationDetails = {
  /** Bắt buộc với các sự kiện bị Kế toán / Trưởng nhóm hủy. */
  reason?: string;
  /** Cảnh báo khi kiểm tra ảnh xác nhận về. */
  warning?: string | null;
  /** Trưởng nhóm hủy đơn đã duyệt: báo cả Bảo vệ. */
  includeSecurity?: boolean;
};

export type NotificationContent = { title: string; body: string; url: string };

export type NotificationTemplate<Info> = {
  /** Giá trị cột `notifications.type`. */
  type: string;
  render: (request: Info, details: NotificationDetails) => NotificationContent;
};

export type TemplateTable<T extends NotificationRequestType> = Record<
  EventsOf<T>,
  NotificationTemplate<RequestInfoOf<T>>
>;

export type RecipientContext = NotificationDetails & { actorId: string | null };

export type RecipientTable<T extends NotificationRequestType> = Record<
  EventsOf<T>,
  (request: RequestInfoOf<T>, context: RecipientContext) => Promise<string[]>
>;
