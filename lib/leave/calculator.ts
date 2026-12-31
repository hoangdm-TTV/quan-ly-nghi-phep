import { getActiveHolidaysInRange } from "@/lib/holidays/queries";
import { calculateLeaveDuration } from "./day-part";
import type { LeavePeriod } from "./day-part";

/** Số ngày nghỉ của đơn, trừ Chủ nhật và ngày lễ đang áp dụng trong khoảng nghỉ. */
export async function calculateLeaveDurationWithHolidays(
  startDateStr: string,
  endDateStr: string,
  startPeriod: LeavePeriod,
  endPeriod: LeavePeriod,
): Promise<number> {
  const holidays = await getActiveHolidaysInRange(startDateStr, endDateStr);
  return calculateLeaveDuration(
    startDateStr,
    endDateStr,
    startPeriod,
    endPeriod,
    holidays,
  );
}
