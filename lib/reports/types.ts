/** Kiểu dữ liệu trang Báo cáo (`/reports`). Dùng được cả ở server và client. */

export type ReportGrouping = "day" | "week" | "month";
export type ReportTab = "leave" | "attendance" | "combined";

export interface ReportFilters {
  fromDate: string;
  toDate: string;
  grouping: ReportGrouping;
  departmentId?: string;
  teamId?: string;
}

export interface PeriodBucket {
  key: string;
  label: string;
  fromDate: string;
  toDate: string;
}

// ---------- Nghỉ phép ----------

export interface LeaveReportSummary {
  requests: number;
  leaveDays: number;
  employees: number;
  pendingRequests: number;
}

export interface LeaveReportPeriod extends PeriodBucket {
  leaveDays: number;
  employees: number;
  requests: number;
}

export interface LeaveReportDepartment {
  departmentId: string | null;
  departmentName: string;
  headcount: number;
  employees: number;
  requests: number;
  leaveDays: number;
}

export interface LeaveReportTeam {
  teamId: string | null;
  teamName: string;
  departmentName: string;
  headcount: number;
  employees: number;
  requests: number;
  leaveDays: number;
}

export interface LeaveReportDay {
  date: string;
  days: number;
}

export interface LeaveReportPerson {
  employeeId: string;
  employeeName: string;
  teamName: string;
  departmentName: string;
  requests: number;
  leaveDays: number;
  dates: LeaveReportDay[];
}

export interface LeaveReport {
  summary: LeaveReportSummary;
  periods: LeaveReportPeriod[];
  departments: LeaveReportDepartment[];
  teams: LeaveReportTeam[];
  people: LeaveReportPerson[];
}

// ---------- Ra ngoài · Đi muộn · Về sớm ----------

export interface AttendanceCounts {
  outing: number;
  late: number;
  early: number;
  minutes: number;
}

export interface AttendanceReportSummary extends AttendanceCounts {
  outingWork: number;
  outingPersonal: number;
  lateReturns: number;
  employees: number;
}

export interface AttendanceReportPeriod extends PeriodBucket, AttendanceCounts {
  outingWork: number;
  outingPersonal: number;
  employees: number;
}

export interface AttendanceReportDepartment extends AttendanceCounts {
  departmentId: string | null;
  departmentName: string;
  employees: number;
}

export interface AttendanceReportTeam extends AttendanceCounts {
  teamId: string | null;
  teamName: string;
  departmentName: string;
  employees: number;
}

export interface AttendanceReportPerson extends AttendanceCounts {
  employeeId: string;
  employeeName: string;
  teamName: string;
  departmentName: string;
  lateReturns: number;
  /** Có tháng đi muộn + về sớm ≥ ngưỡng nhắc nhở. */
  flagged: boolean;
}

export interface AttendanceReport {
  summary: AttendanceReportSummary;
  periods: AttendanceReportPeriod[];
  departments: AttendanceReportDepartment[];
  teams: AttendanceReportTeam[];
  people: AttendanceReportPerson[];
}

/** Ngưỡng tô màu: đi muộn + về sớm trong một tháng. */
export const LATE_EARLY_FLAG_THRESHOLD = 3;
/** Khoảng báo cáo tối đa (ngày) để truy vấn tách từng ngày không quá nặng. */
export const MAX_REPORT_RANGE_DAYS = 366;
