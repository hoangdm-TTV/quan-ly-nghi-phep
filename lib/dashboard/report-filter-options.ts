import type {
  DashboardLeaveStatus,
  DashboardOutOfficeStatus,
} from "@/lib/dashboard/queries";

export type DashboardDateView =
  | "day"
  | "week"
  | "month"
  | "year"
  | "range"
  | "all";

export interface DashboardDateFilterSelection {
  view: DashboardDateView;
  dayDate: string;
  weekDate: string;
  month: string;
  year: string;
  fromDate: string;
  toDate: string;
}

export const dashboardDateViewOptions: {
  value: DashboardDateView;
  label: string;
}[] = [
  { value: "day", label: "Ngày" },
  { value: "week", label: "Tuần" },
  { value: "month", label: "Tháng" },
  { value: "year", label: "Năm" },
  { value: "range", label: "Từ ngày – đến ngày" },
  { value: "all", label: "Tất cả" },
];

export const leaveReportStatusOptions: {
  value: DashboardLeaveStatus;
  label: string;
}[] = [
  { value: "ALL", label: "Tất cả trạng thái" },
  { value: "PENDING", label: "Chờ duyệt" },
  { value: "APPROVED_BY_LEAD", label: "Chờ Giám đốc" },
  { value: "WAITING_FOR_DOC", label: "Chờ nộp giấy" },
  { value: "COMPLETED", label: "Hoàn tất" },
  { value: "REJECTED", label: "Từ chối" },
  { value: "CANCELLED", label: "Đã hủy" },
];

export const outOfficeReportStatusOptions: {
  value: DashboardOutOfficeStatus;
  label: string;
}[] = [
  { value: "ALL", label: "Tất cả trạng thái" },
  { value: "PENDING", label: "Chờ duyệt" },
  { value: "APPROVED", label: "Chờ xác nhận ra/về" },
  { value: "RECORDED", label: "Đã ghi nhận (không cần duyệt)" },
  { value: "COMPLETED", label: "Hoàn tất" },
  { value: "REJECTED", label: "Từ chối" },
  { value: "CANCELLED", label: "Đã hủy" },
];

export function isDashboardDateView(
  value?: string,
): value is DashboardDateView {
  return dashboardDateViewOptions.some((option) => option.value === value);
}

export function isDashboardLeaveStatus(
  value?: string,
): value is DashboardLeaveStatus {
  return leaveReportStatusOptions.some((option) => option.value === value);
}

export function isDashboardOutOfficeStatus(
  value?: string,
): value is DashboardOutOfficeStatus {
  return outOfficeReportStatusOptions.some((option) => option.value === value);
}
