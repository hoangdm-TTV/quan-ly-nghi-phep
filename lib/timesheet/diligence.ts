/** Tiền chuyên cần: cả tháng nghỉ không quá 8 giờ thì được thưởng. */
import { HOLIDAY_SYMBOL, hoursOf, symbolOf } from "./cells";
import { FULL_DAY_HOURS, holidayDays } from "./check";
import { weekdayOf } from "./month";
import type { DayCells } from "./types";

export const DILIGENCE_BONUS = 500_000;
export const MAX_HOURS_OFF = 8;

export type DiligenceFilter = "" | "yes" | "no";

export const hasDiligenceBonus = (hoursOff: number) => hoursOff <= MAX_HOURS_OFF;

/**
 * Số giờ nghỉ trong tháng của từng người, theo thứ tự `rows`: phần còn thiếu so với 8 giờ của mỗi
 * ngày Thứ 2–Thứ 7 (nghỉ có phép, không phép, đi muộn, về sớm, chưa vào làm hoặc đã nghỉ hẳn).
 * Tăng ca không bù giờ nghỉ. Bỏ qua ngày lễ và ngày cả công ty chưa có dữ liệu.
 * `rows` phải là cả bảng công, chưa lọc, vì ngày lễ được nhận ra theo số người ghi NL.
 */
export function monthlyHoursOff(rows: Array<{ days: DayCells[] }>, month: string): number[] {
  const holidays = holidayDays(rows);
  const isWorkday = (rows[0]?.days ?? []).map(
    (_, index) =>
      weekdayOf(month, index + 1) !== 0 &&
      !holidays.has(index + 1) &&
      rows.some((row) => row.days[index].some(Boolean)),
  );
  return rows.map(({ days }) => {
    const total = days.reduce((sum, cells, index) => {
      if (!isWorkday[index] || symbolOf(cells[0]) === HOLIDAY_SYMBOL) return sum;
      return sum + Math.max(0, FULL_DAY_HOURS - hoursOf(cells[0]) - hoursOf(cells[2]));
    }, 0);
    return Math.round(total * 100) / 100;
  });
}
