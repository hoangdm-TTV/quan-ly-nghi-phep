/** Mức lương và hệ số theo tháng áp dụng. Dùng được cả ở server và client. */
import { monthLabel, previousMonth } from "@/lib/timesheet/month";

/** Áp dụng từ đầu, cho mọi tháng trước bản kế tiếp. */
export const START_MONTH = "2000-01";

export interface Version<T> {
  /** Tháng bắt đầu áp dụng, "YYYY-MM". */
  from: string;
  values: T;
}

/** Bản áp dụng cho `month`: bản gần nhất từ tháng đó trở về trước. */
export function versionAt<T>(versions: Version<T>[], month: string): Version<T> | null {
  return versions.reduce<Version<T> | null>(
    (best, item) => (item.from <= month && (!best || item.from > best.from) ? item : best),
    null,
  );
}

export const fromLabel = (from: string) => (from === START_MONTH ? "Từ đầu" : `Từ ${monthLabel(from).toLowerCase()}`);

/** "Từ tháng 1/2027 đến tháng 3/2027"; `next` là tháng của bản kế tiếp. */
export const rangeLabel = (from: string, next: string | null) =>
  next ? `${fromLabel(from)} đến hết ${monthLabel(previousMonth(next)).toLowerCase()}` : `${fromLabel(from)} trở đi`;

const nextMonth = (month: string) => {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 1)).toISOString().slice(0, 7);
};

/** Số tháng sắp tới chọn được, để nhập trước mức mới. */
const MONTHS_AHEAD = 3;

/** Các tháng chọn được trong form, mới nhất trước: từ tháng cũ nhất có công tới vài tháng sau tháng này. */
export function selectableMonths(payrollMonths: string[], currentMonth: string): string[] {
  const sorted = [...payrollMonths, currentMonth].sort();
  const months = [sorted[0]];
  let last = sorted[sorted.length - 1];
  for (let index = 0; index < MONTHS_AHEAD; index++) last = nextMonth(last);
  while (months[months.length - 1] < last) months.push(nextMonth(months[months.length - 1]));
  return months.reverse();
}
