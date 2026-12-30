import { daysInMonth, weekdayOf } from "./month";
import type { MonthPerson, MonthView } from "./month-view";
import type { TimesheetTotals } from "./types";
import type { MonthHours } from "./work-rules";

/** Thứ tự dòng, cột giống sheet bảng công của Kế toán. */
const SHIFT_ROWS = ["Ca ngày", "Tăng ca ngày", "Ca đêm", "Tăng ca đêm", "Tiền ăn"];
const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];
const TOTALS: Array<{ label: string; key: keyof TimesheetTotals }> = [
  { label: "Ngày công", key: "workDays" },
  { label: "Ca ngày", key: "dayHours" },
  { label: "TCN", key: "dayOvertime" },
  { label: "CĐ", key: "nightHours" },
  { label: "TCĐ", key: "nightOvertime" },
  { label: "CNN", key: "sundayDay" },
  { label: "CNĐ", key: "sundayNight" },
  { label: "Lễ ngày", key: "holidayDay" },
  { label: "Lễ đêm", key: "holidayNight" },
];
/** Ngày có giờ chấm nhưng chưa quy ra công được. */
const CHECK_MARK = "?";

export interface WorkedRow {
  employee_code: string | null;
  employee_name: string;
  section: string;
  worked: MonthHours;
}

const shown = (value: number) => (value ? String(Math.round(value * 100) / 100) : "-");

function toPerson({ worked, ...row }: WorkedRow, position: number): MonthPerson {
  const firstLine = position * SHIFT_ROWS.length;
  return {
    name: row.employee_name,
    stt: String(position + 1),
    details: [
      row.employee_code,
      row.section,
      worked.checkDays.length > 0 && `Cần xem ngày ${worked.checkDays.join(", ")}`,
    ].filter((value): value is string => Boolean(value)),
    extra: [],
    rows: SHIFT_ROWS.map((label, shift) => {
      const isFirst = shift === 0;
      const isChecked = (index: number) => isFirst && worked.checkDays.includes(index + 1);
      return {
        n: firstLine + shift + 1,
        cells: [
          label,
          ...worked.days.map((cells, index) => (isChecked(index) ? CHECK_MARK : (cells[shift] ?? ""))),
          ...TOTALS.map(({ key }) => (isFirst ? shown(worked.totals[key]) : "")),
        ],
      };
    }),
  };
}

/** Số ngày làm việc chuẩn của tháng: trừ Chủ nhật và ngày lễ. */
export const standardWorkDays = (month: string, holidays: Set<number>) =>
  Array.from({ length: daysInMonth(month) }, (_, index) => index + 1).filter(
    (day) => weekdayOf(month, day) !== 0 && !holidays.has(day),
  ).length;

/**
 * Dựng bảng công từng ngày cùng dạng với sheet của Kế toán. `rows`: những người ở trang này, người đầu có số
 * thứ tự `offset` + 1. `everyone`: mọi người khớp bộ lọc, để cộng tổng trên tiêu đề.
 */
export function workedView(
  rows: WorkedRow[],
  everyone: Array<Pick<MonthHours, "totals">>,
  month: string,
  holidays: Set<number>,
  offset = 0,
): MonthView {
  const dayCount = daysInMonth(month);
  const sumOf = (key: keyof TimesheetTotals) => everyone.reduce((sum, { totals }) => sum + totals[key], 0);
  return {
    intro: [],
    shiftColumn: 0,
    columns: [
      ...Array.from({ length: dayCount }, (_, index) => ({
        index: index + 1,
        label: String(index + 1),
        weekday: WEEKDAYS[weekdayOf(month, index + 1)],
      })),
      ...TOTALS.map(({ label, key }, index) => ({
        index: dayCount + 1 + index,
        label,
        // Như sheet gốc: cột Ngày công ghi công chuẩn của tháng, các cột khác ghi tổng cả công ty.
        weekday: key === "workDays" ? String(standardWorkDays(month, holidays)) : shown(sumOf(key)),
      })),
    ],
    people: rows.map((row, index) => toPerson(row, offset + index)),
  };
}
