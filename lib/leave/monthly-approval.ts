import type { PoolClient } from "pg";
import {
  calculateLeaveDurationsByMonth,
  getLeaveMonthRanges,
  LeavePeriod,
} from "./day-part";

type LeaveRequestPeriod = {
  start_date: string;
  end_date: string;
  start_day_part: LeavePeriod;
  end_day_part: LeavePeriod;
};

type HolidayPeriod = {
  start_date: string;
  end_date: string;
};

export function doesRequireDirectorApproval(
  requestDuration: number,
  existingMonthlyTotals: Map<string, number>,
  requestMonthlyDurations: { month: string; durationDays: number }[],
): boolean {
  return (
    requestDuration > 1 ||
    requestMonthlyDurations.some(
      ({ month, durationDays }) =>
        (existingMonthlyTotals.get(month) ?? 0) + durationDays > 1,
    )
  );
}

export async function requiresDirectorApprovalForLeave(
  client: PoolClient,
  {
    employeeId,
    startDate,
    endDate,
    startDayPart,
    endDayPart,
    durationDays,
    excludeRequestId,
  }: {
    employeeId: string;
    startDate: string;
    endDate: string;
    startDayPart: LeavePeriod;
    endDayPart: LeavePeriod;
    durationDays: number;
    excludeRequestId?: string;
  },
): Promise<boolean> {
  if (durationDays > 1) return true;

  const monthRanges = getLeaveMonthRanges(startDate, endDate);
  if (monthRanges.length === 0) return false;
  const firstRange = monthRanges[0];
  const lastRange = monthRanges[monthRanges.length - 1];

  const [existingRequests, activeHolidays] = await Promise.all([
    client.query<LeaveRequestPeriod>(
      `SELECT start_date::text AS start_date,
              end_date::text AS end_date,
              start_day_part,
              end_day_part
         FROM leave_requests
        WHERE employee_id = $1
          AND status IN ('PENDING', 'APPROVED_BY_LEAD', 'WAITING_FOR_DOC', 'COMPLETED')
          AND start_date <= $3::date
          AND end_date >= $2::date
          AND ($4::uuid IS NULL OR id <> $4::uuid)`,
      [employeeId, firstRange.startDate, lastRange.endDate, excludeRequestId ?? null],
    ),
    client.query<HolidayPeriod>(
      `SELECT start_date::text AS start_date, end_date::text AS end_date
         FROM holidays
        WHERE is_active = TRUE
          AND start_date <= $2::date
          AND end_date >= $1::date`,
      [firstRange.startDate, lastRange.endDate],
    ),
  ]);

  const existingMonthlyTotals = new Map<string, number>();
  for (const request of existingRequests.rows) {
    for (const { month, durationDays: monthlyDuration } of
      calculateLeaveDurationsByMonth(
        request.start_date,
        request.end_date,
        request.start_day_part,
        request.end_day_part,
        activeHolidays.rows,
      )) {
      existingMonthlyTotals.set(
        month,
        (existingMonthlyTotals.get(month) ?? 0) + monthlyDuration,
      );
    }
  }

  const requestMonthlyDurations = calculateLeaveDurationsByMonth(
    startDate,
    endDate,
    startDayPart,
    endDayPart,
    activeHolidays.rows,
  );

  return doesRequireDirectorApproval(
    durationDays,
    existingMonthlyTotals,
    requestMonthlyDurations,
  );
}
