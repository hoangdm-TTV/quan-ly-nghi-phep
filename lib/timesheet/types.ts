/** Kiểu dữ liệu bảng công. Dùng được cả ở server và client. */

/** [ca ngày, tăng ca ngày, ca đêm, tăng ca đêm]; "" là ô trống. */
export type DayCells = [string, string, string, string];

/** Các cột tổng Kế toán đã tính trong file. */
export interface TimesheetTotals {
  workDays: number;
  dayHours: number;
  dayOvertime: number;
  nightHours: number;
  nightOvertime: number;
  sundayDay: number;
  sundayNight: number;
  holidayDay: number;
  holidayNight: number;
}

export interface ParsedRow {
  employeeCode: string | null;
  employeeName: string;
  section: string;
  /** Phần tử 0 là ngày 1. */
  days: DayCells[];
  totals: TimesheetTotals | null;
}

export interface ParsedTimesheet {
  sheetName: string;
  hasTotals: boolean;
  rows: ParsedRow[];
}

export type IssueKind =
  | "NAME_MISMATCH"
  | "NO_ACCOUNT"
  | "NO_CODE"
  | "DUPLICATE_CODE"
  | "TOTAL_MISMATCH"
  | "LEAVE_MISMATCH"
  | "CLOCK_TIME"
  | "UNKNOWN_SYMBOL";

export interface TimesheetIssue {
  kind: IssueKind;
  employeeCode: string | null;
  employeeName: string;
  message: string;
}

export type TimesheetStatus = "DRAFT" | "PROVISIONAL" | "PUBLISHED";
