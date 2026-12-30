import Link from "next/link";
import { formatNumber } from "@/lib/date-time";
import { hasAttendance, isClockTime, paidLeaveOf, unpaidLeaveOf } from "@/lib/timesheet/cells";
import { weekdayOf } from "@/lib/timesheet/month";
import type { CompanyTimesheetRow } from "@/lib/timesheet/queries";
import type { DayCells } from "@/lib/timesheet/types";
import type { MonthHours } from "@/lib/timesheet/work-rules";
import { NoAccount } from "./company-table";
import { SHIFT_NAMES, shortLabel, valueClass } from "./day-label";

type AttendanceTableRow = CompanyTimesheetRow & { worked: MonthHours };

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

const COUNTS: Array<{ label: string; valueOf: (cells: DayCells) => number }> = [
  { label: "Có chấm công", valueOf: (cells) => (hasAttendance(cells) ? 1 : 0) },
  { label: "Nghỉ phép", valueOf: paidLeaveOf },
  { label: "Không phép", valueOf: unpaidLeaveOf },
];

const countDays = (row: CompanyTimesheetRow, valueOf: (cells: DayCells) => number) =>
  row.days.reduce((sum, cells) => sum + valueOf(cells), 0);

/** Số tạm tính từ giờ chấm. Giờ Chủ nhật, ngày lễ (đã gồm tăng ca) tách riêng như bảng công. */
const WORKED: Array<{ label: string; valueOf: (worked: MonthHours) => number; warn?: boolean }> = [
  { label: "Công tạm tính", valueOf: ({ totals }) => totals.workDays },
  { label: "Tăng ca (giờ)", valueOf: ({ totals }) => totals.dayOvertime },
  { label: "CN, lễ (giờ)", valueOf: ({ totals }) => totals.sundayDay + totals.holidayDay },
  { label: "Ngày cần xem", valueOf: ({ checkDays }) => checkDays.length, warn: true },
];

const describe = (row: CompanyTimesheetRow) => [row.employee_code, row.section].filter(Boolean).join(" · ");

/** Dữ liệu chấm công của công ty: giờ vào/ra, công tạm tính và ký hiệu nghỉ từng ngày, tới ngày `lastDay`. */
export default function CompanyAttendanceTable({
  rows,
  month,
  lastDay,
  detailPath,
}: {
  rows: AttendanceTableRow[];
  month: string;
  lastDay: number;
  /** Trang chi tiết của một dòng, vd. "/timesheet/attendance". */
  detailPath: string;
}) {
  const dayNumbers = Array.from({ length: lastDay }, (_, index) => index + 1);
  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={`${detailPath}/${row.id}`} prefetch={false} className="flex items-center justify-between gap-3 px-4 py-3 active:bg-slate-50">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-900">{row.employee_name}</span>
                <span className="block truncate text-xs text-slate-500">{describe(row)}</span>
                {COUNTS.slice(1).some(({ valueOf }) => countDays(row, valueOf) > 0) && (
                  <span className="block text-xs text-slate-600">
                    {COUNTS.slice(1)
                      .filter(({ valueOf }) => countDays(row, valueOf) > 0)
                      .map(({ label, valueOf }) => `${label} ${formatNumber(countDays(row, valueOf), 2)} ngày`)
                      .join(" · ")}
                  </span>
                )}
                {row.worked.checkDays.length > 0 && (
                  <span className="block text-xs font-medium text-amber-800">{row.worked.checkDays.length} ngày cần xem</span>
                )}
                {!row.user_id && <span className="mt-1 block"><NoAccount /></span>}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-base font-bold text-slate-900">{formatNumber(row.worked.totals.workDays, 2)}</span>
                <span className="block text-[11px] text-slate-500">công tạm tính</span>
                <span className="block text-[11px] text-slate-500">tăng ca {formatNumber(row.worked.totals.dayOvertime, 2)} giờ</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="isolate hidden max-h-[75vh] overflow-auto md:block" tabIndex={0} role="region" aria-label="Dữ liệu chấm công">
        <table className="min-w-full text-sm">
          <thead className="text-xs font-bold text-slate-600">
            <tr>
              <th scope="col" className="sticky left-0 top-0 z-30 after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-slate-200 bg-slate-50 px-4 py-3 text-left">Nhân viên</th>
              {[...WORKED, ...COUNTS].map(({ label }) => (
                <th key={label} scope="col" className="sticky top-0 z-20 bg-slate-50 px-2 py-3 text-right">{label}</th>
              ))}
              {dayNumbers.map((day) => {
                const weekday = weekdayOf(month, day);
                return (
                  <th key={day} scope="col" className={`sticky top-0 z-20 px-1.5 py-2 text-center ${weekday === 0 ? "bg-rose-50 text-rose-700" : "bg-slate-50"}`}>
                    <span className="block">{day}</span>
                    <span className="block text-[11px] font-medium">{WEEKDAYS[weekday]}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.id} className="group hover:bg-slate-50">
                <td className="sticky left-0 z-10 after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-slate-200 bg-white px-4 py-2.5 group-hover:bg-slate-50">
                  <Link href={`${detailPath}/${row.id}`} prefetch={false} className="whitespace-nowrap font-semibold text-emerald-800 hover:underline">
                    {row.employee_name}
                  </Link>
                  <p className="whitespace-nowrap text-xs text-slate-500">{describe(row)}</p>
                  {!row.user_id && <NoAccount />}
                </td>
                {WORKED.map(({ label, valueOf, warn }, index) => {
                  const value = valueOf(row.worked);
                  return (
                    <td
                      key={label}
                      title={warn && value ? `Ngày ${row.worked.checkDays.join(", ")}` : undefined}
                      className={`px-2 py-2.5 text-right tabular-nums ${index === 0 ? "font-bold text-slate-900" : warn && value ? "font-bold text-amber-800" : "text-slate-700"}`}
                    >
                      {value ? formatNumber(value, 2) : "–"}
                    </td>
                  );
                })}
                {COUNTS.map(({ label, valueOf }) => {
                  const value = countDays(row, valueOf);
                  return (
                    <td key={label} className="px-2 py-2.5 text-right tabular-nums text-slate-700">
                      {value ? formatNumber(value, 2) : "–"}
                    </td>
                  );
                })}
                {dayNumbers.map((day) => (
                  <td key={day} className={`px-1.5 py-2 text-center text-xs tabular-nums ${weekdayOf(month, day) === 0 ? "bg-rose-50/50" : ""}`}>
                    {row.days?.[day - 1]?.map((value, shift) =>
                      value ? (
                        <span key={shift} title={`${isClockTime(value) ? "Giờ chấm" : SHIFT_NAMES[shift]}: ${value}`} className={`block whitespace-nowrap leading-tight ${valueClass(value)}`}>
                          {shortLabel(value, shift)}
                        </span>
                      ) : null,
                    )}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
