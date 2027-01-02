import "server-only";
import { query } from "@/lib/db/pool";
import { getHourlyDeductions } from "@/lib/hourly-checks/deductions";
import { getAttendanceMonths, getCompanyAttendance } from "@/lib/timesheet/attendance";
import { holidayDays } from "@/lib/timesheet/check";
import { monthlyHoursOff } from "@/lib/timesheet/diligence";
import { getOutings } from "@/lib/timesheet/outings";
import { getCompanyTimesheet, getVisibleTimesheets } from "@/lib/timesheet/queries";
import type { TimesheetStatus } from "@/lib/timesheet/types";
import { knownDays, openDayOf, workedMonth, type MonthHours } from "@/lib/timesheet/work-rules";
import type { PayrollHours } from "./calculator";

export interface PayrollMonth {
  month: string;
  /** "COMPUTED": Kế toán chưa tổng hợp, ứng dụng tính từ giờ chấm. */
  status: TimesheetStatus | "COMPUTED";
  updatedAt: Date;
}

export interface PayrollPerson extends PayrollHours {
  id: string;
  userId: string;
  code: string | null;
  name: string;
  /** Chức vụ hiện tại trong hồ sơ; rỗng khi chưa có. */
  position: string;
  /** Các ngày có giờ chấm nhưng chưa tính được công. */
  checkDays: number[];
}

export interface PayrollMonthPeople {
  people: PayrollPerson[];
  /** Ngày cuối đã đủ giờ chấm. */
  lastDay: number;
  /** Số người trong bảng công chưa có tài khoản hoặc phòng ban, nên không nằm ở bảng lương nào. */
  unassigned: number;
}

/** Các tháng tính được lương, mới nhất trước. Nơi gọi phải kiểm tra quyền. */
export async function getPayrollMonths(): Promise<PayrollMonth[]> {
  const [timesheets, attendance] = await Promise.all([getVisibleTimesheets(), getAttendanceMonths()]);
  const official = timesheets
    .filter((item) => item.has_totals)
    .map((item): PayrollMonth => ({ month: item.month, status: item.status, updatedAt: item.uploaded_at }));
  const known = new Set(official.map((item) => item.month));
  const computed = attendance
    .filter((item) => !known.has(item.month))
    .map((item): PayrollMonth => ({ month: item.month, status: "COMPUTED", updatedAt: item.updated_at }));
  return [...official, ...computed].sort((a, b) => b.month.localeCompare(a.month));
}

async function getPositions(departmentId: string): Promise<Map<string, string>> {
  const { rows } = await query<{ id: string; position: string }>(
    "SELECT id, COALESCE(position, '') AS position FROM users WHERE department_id = $1",
    [departmentId],
  );
  return new Map(rows.map((row) => [row.id, row.position]));
}

/**
 * Công của một phòng ban trong một tháng, cùng số với trang Bảng công công ty. Phải đọc cả công ty vì ngày
 * lễ và ngày chưa đủ dữ liệu được nhận ra theo số đông. Nơi gọi phải kiểm tra quyền.
 */
export async function getPayrollPeople(
  { month, status }: PayrollMonth,
  departmentId: string,
): Promise<PayrollMonthPeople> {
  const isComputed = status === "COMPUTED";
  const all = isComputed ? await getCompanyAttendance(month) : await getCompanyTimesheet(month, false);
  const openFrom = openDayOf(all);
  let hours: Array<MonthHours | null>;
  let hoursOff: number[];
  if (isComputed) {
    const holidays = holidayDays(all);
    const outings = await getOutings(month);
    const deductions = await getHourlyDeductions(all, month, outings);
    const worked = all.map((row) =>
      workedMonth(row, month, holidays, {
        openFrom,
        outings: outings.get(row.user_id ?? ""),
        deductions: deductions.get(row.id),
      }),
    );
    hours = worked;
    hoursOff = monthlyHoursOff(worked.map((item) => knownDays(item, openFrom)), month);
  } else {
    hours = all.map((row) => row.totals && { days: row.days, totals: row.totals, checkDays: [] });
    hoursOff = monthlyHoursOff(all, month);
  }
  const positions = await getPositions(departmentId);
  const people = all.flatMap((row, index): PayrollPerson[] => {
    const own = hours[index];
    if (row.department_id !== departmentId || !row.user_id || !own) return [];
    return [{
      id: row.id, userId: row.user_id, code: row.employee_code, name: row.employee_name,
      position: positions.get(row.user_id) ?? "", hoursOff: hoursOff[index], ...own,
    }];
  });
  return { people, lastDay: openFrom - 1, unassigned: all.filter((row) => !row.department_id).length };
}
