/** Đọc nghĩa của một ô trong bảng công. Dùng được cả ở server và client. */
import type { DayCells } from "./types";

const CLOCK_PATTERN = /^\d{1,2}:\d{2}$/;

/** Ô ghi giờ chấm ("07:18"), chưa quy ra số giờ công. */
export const isClockTime = (value: string) => CLOCK_PATTERN.test(value);

/** Số giờ trong ô; chữ, giờ chấm và ô trống là 0. */
export function hoursOf(value: string): number {
  return /^\d+(\.\d+)?$/.test(value) ? Number(value) : 0;
}

/** Ngày có giờ chấm hoặc có số giờ công. */
export const hasAttendance = (cells: DayCells) =>
  cells.some((value) => isClockTime(value) || hoursOf(value) > 0);

/** So ký hiệu không phân biệt hoa thường, khoảng trắng: "1/2 kp" = "1/2KP". */
export const symbolOf = (value: string) => value.toLocaleUpperCase("vi").replace(/\s+/g, "");

const PAID_LEAVE: Record<string, number> = { P: 1, CP: 1, "1/2P": 0.5 };
const UNPAID_LEAVE: Record<string, number> = { KP: 1, "1/2KP": 0.5 };

export const HOLIDAY_SYMBOL = "NL";

/** Ký hiệu Kế toán đang dùng trong các bảng công cũ. */
const KNOWN_SYMBOLS = new Set([
  ...Object.keys(PAID_LEAVE),
  ...Object.keys(UNPAID_LEAVE),
  HOLIDAY_SYMBOL,
  "TS", "NH", "CG", "HHĐ", "KTC", "KCV", "KCD", "TV", "HL",
]);

export function isUnknownSymbol(value: string): boolean {
  return value !== "" && !isClockTime(value) && !/^\d+(\.\d+)?$/.test(value) &&
    !KNOWN_SYMBOLS.has(symbolOf(value));
}

const sumSymbols = (cells: DayCells, weights: Record<string, number>) =>
  cells.reduce((sum, value) => sum + (weights[symbolOf(value)] ?? 0), 0);

/** Số ngày nghỉ có phép / không phép ghi trong một ngày công. */
export const paidLeaveOf = (cells: DayCells) => sumSymbols(cells, PAID_LEAVE);
export const unpaidLeaveOf = (cells: DayCells) => sumSymbols(cells, UNPAID_LEAVE);
