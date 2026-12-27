import { validDate } from "@/lib/validation/date";

/** Đọc tháng "YYYY-MM" từ URL/form; undefined nếu không hợp lệ. */
export function validMonth(value: unknown): string | undefined {
  return typeof value === "string" && validDate(`${value}-01`) ? value : undefined;
}

export function daysInMonth(month: string): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}

/** 0 là Chủ nhật, 1 là Thứ 2, ..., 6 là Thứ 7. */
export function weekdayOf(month: string, day: number): number {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 1, day)).getUTCDay();
}

export function isoDateOf(month: string, day: number): string {
  return `${month}-${String(day).padStart(2, "0")}`;
}

/** "2026-11" → "Tháng 11/2026". */
export function monthLabel(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return `Tháng ${monthNumber}/${year}`;
}

export function previousMonth(month: string): string {
  const [year, monthNumber] = month.split("-").map(Number);
  return new Date(Date.UTC(year, monthNumber - 2, 1)).toISOString().slice(0, 7);
}
