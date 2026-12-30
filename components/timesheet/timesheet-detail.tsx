import { formatNumber } from "@/lib/date-time";
import { paidLeaveOf, unpaidLeaveOf } from "@/lib/timesheet/cells";
import type { TimesheetDetail } from "@/lib/timesheet/queries";
import type { DayCells, TimesheetTotals } from "@/lib/timesheet/types";
import TimesheetCalendar from "./timesheet-calendar";

export const HOUR_TILES: Array<{ key: keyof TimesheetTotals; label: string }> = [
  { key: "dayHours", label: "Ca ngày" },
  { key: "dayOvertime", label: "Tăng ca ngày" },
  { key: "nightHours", label: "Ca đêm" },
  { key: "nightOvertime", label: "Tăng ca đêm" },
  { key: "sundayDay", label: "Chủ nhật ngày" },
  { key: "sundayNight", label: "Chủ nhật đêm" },
  { key: "holidayDay", label: "Lễ ngày" },
  { key: "holidayNight", label: "Lễ đêm" },
];

export function Tile({ label, value, unit, strong = false }: { label: string; value: number; unit: string; strong?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl border p-3 ${strong ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50/60"}`}>
      <dt className="text-xs text-slate-500">{label}</dt>
      <dd className="mt-0.5 whitespace-nowrap text-lg font-bold text-slate-900">
        {formatNumber(value, 2)} <span className="text-xs font-medium text-slate-500">{unit}</span>
      </dd>
    </div>
  );
}

const sumDays = (days: DayCells[], valueOf: (cells: DayCells) => number) =>
  days.reduce((sum, cells) => sum + valueOf(cells), 0);

/** Số tổng + lịch công từng ngày của một người. */
export default function TimesheetDetailView({ sheet }: { sheet: TimesheetDetail }) {
  const { totals } = sheet;
  return (
    <div className="space-y-4">
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <h2 className="text-base font-bold text-slate-900">{sheet.employee_name}</h2>
        <p className="mt-0.5 text-xs text-slate-500">
          {[sheet.employee_code, sheet.section].filter(Boolean).join(" · ")}
        </p>
        {totals ? (
          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            <Tile label="Ngày công" value={totals.workDays} unit="công" strong />
            <Tile label="Nghỉ có phép" value={sumDays(sheet.days, paidLeaveOf)} unit="ngày" />
            <Tile label="Nghỉ không phép" value={sumDays(sheet.days, unpaidLeaveOf)} unit="ngày" />
            {HOUR_TILES.filter(({ key }) => totals[key] !== 0).map(({ key, label }) => (
              <Tile key={key} label={label} value={totals[key]} unit="giờ" />
            ))}
          </dl>
        ) : sheet.status === "PROVISIONAL" ? null : (
          // Bản tạm tính đã có ProvisionalNotice báo điều này ở đầu trang.
          <p className="mt-4 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
            Tháng này mới có giờ chấm công vào/ra, chưa tổng hợp số công.
          </p>
        )}
      </section>
      <section className="rounded-2xl border border-slate-200 bg-white p-2.5 pt-4 shadow-xs sm:p-6">
        <h2 className="mb-3 px-1 text-base font-bold text-slate-900">{totals ? "Công từng ngày" : "Giờ chấm công từng ngày"}</h2>
        <TimesheetCalendar month={sheet.month} days={sheet.days} />
      </section>
    </div>
  );
}
