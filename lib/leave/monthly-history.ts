import { query } from "@/lib/db/pool";
import {
  calculateLeaveDuration,
  calculateLeaveDurationsByMonth,
  getLeaveMonthRanges,
  LeavePeriod,
} from "./day-part";
import type { LeaveStatus } from "./workflow";

/** Trạng thái được tính vào tổng ngày nghỉ trong tháng (giống quy tắc cần GĐ duyệt). */
const COUNTED_STATUSES: LeaveStatus[] = [
  "PENDING",
  "APPROVED_BY_LEAD",
  "WAITING_FOR_DOC",
  "COMPLETED",
];
const APPROVED_STATUSES: LeaveStatus[] = ["WAITING_FOR_DOC", "COMPLETED"];

type RequestPeriod = {
  id: string;
  employee_id: string;
  start_date: string;
  end_date: string;
  start_day_part: LeavePeriod;
  end_day_part: LeavePeriod;
};

type HolidayRange = { start_date: string; end_date: string };

export type MonthlyLeaveEntry = {
  requestId: string;
  startDate: string;
  endDate: string;
  startPeriod: LeavePeriod;
  endPeriod: LeavePeriod;
  durationDays: number;
  approved: boolean;
};

export type MonthlyLeaveSummary = {
  /** "YYYY-MM" */
  month: string;
  entries: MonthlyLeaveEntry[];
  takenDays: number;
  /** Tổng trong tháng nếu duyệt đơn đang xem. */
  totalIfApproved: number;
};

/**
 * Với mỗi đơn đang duyệt: liệt kê các đơn nghỉ khác của cùng nhân viên
 * trong các tháng mà đơn đó rơi vào. Một truy vấn đơn + một truy vấn ngày lễ cho cả danh sách.
 */
export async function getMonthlyLeaveHistoryForRequests(
  requests: RequestPeriod[],
): Promise<Map<string, MonthlyLeaveSummary[]>> {
  const result = new Map<string, MonthlyLeaveSummary[]>();
  if (requests.length === 0) return result;

  let rangeStart = "";
  let rangeEnd = "";
  for (const req of requests) {
    const months = getLeaveMonthRanges(req.start_date, req.end_date);
    if (months.length === 0) continue;
    const first = months[0].startDate;
    const last = months[months.length - 1].endDate;
    if (!rangeStart || first < rangeStart) rangeStart = first;
    if (!rangeEnd || last > rangeEnd) rangeEnd = last;
  }
  if (!rangeStart) return result;

  const employeeIds = Array.from(new Set(requests.map((r) => r.employee_id)));

  const [others, holidays] = await Promise.all([
    query<RequestPeriod & { status: LeaveStatus }>(
      `SELECT id,
              employee_id,
              start_date::text AS start_date,
              end_date::text AS end_date,
              start_day_part,
              end_day_part,
              status
         FROM leave_requests
        WHERE employee_id = ANY($1::uuid[])
          AND status = ANY($2::text[])
          AND start_date <= $4::date
          AND end_date >= $3::date
        ORDER BY start_date ASC`,
      [employeeIds, COUNTED_STATUSES, rangeStart, rangeEnd],
    ),
    query<HolidayRange>(
      `SELECT start_date::text AS start_date, end_date::text AS end_date
         FROM holidays
        WHERE is_active = TRUE
          AND start_date <= $2::date
          AND end_date >= $1::date`,
      [rangeStart, rangeEnd],
    ),
  ]);

  for (const req of requests) {
    const requestMonths = calculateLeaveDurationsByMonth(
      req.start_date,
      req.end_date,
      req.start_day_part,
      req.end_day_part,
      holidays.rows,
    );

    const summaries = requestMonths.map(({ month, durationDays }) => {
      const range = getLeaveMonthRanges(`${month}-01`, `${month}-01`)[0];
      const entries: MonthlyLeaveEntry[] = [];

      for (const other of others.rows) {
        if (other.id === req.id || other.employee_id !== req.employee_id)
          continue;
        if (other.start_date > range.endDate || other.end_date < range.startDate)
          continue;

        const startDate =
          other.start_date > range.startDate ? other.start_date : range.startDate;
        const endDate =
          other.end_date < range.endDate ? other.end_date : range.endDate;
        const startPeriod: LeavePeriod =
          startDate === other.start_date ? other.start_day_part : "MORNING";
        const endPeriod: LeavePeriod =
          endDate === other.end_date ? other.end_day_part : "AFTERNOON";
        const days = calculateLeaveDuration(
          startDate,
          endDate,
          startPeriod,
          endPeriod,
          holidays.rows,
        );
        if (days <= 0) continue;

        entries.push({
          requestId: other.id,
          startDate,
          endDate,
          startPeriod,
          endPeriod,
          durationDays: days,
          approved: APPROVED_STATUSES.includes(other.status),
        });
      }

      const takenDays = entries.reduce((sum, e) => sum + e.durationDays, 0);
      return {
        month,
        entries,
        takenDays,
        totalIfApproved: takenDays + durationDays,
      };
    });

    result.set(req.id, summaries);
  }

  return result;
}
