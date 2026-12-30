import Link from "next/link";
import StatusBadge from "@/components/shared/status-badge";
import { formatNumber } from "@/lib/date-time";
import type { CompanyRow } from "@/lib/timesheet/company-filter";
import { DILIGENCE_BONUS, hasDiligenceBonus } from "@/lib/timesheet/diligence";
import type { TimesheetTotals } from "@/lib/timesheet/types";

const COLUMNS: Array<{ key: keyof TimesheetTotals; label: string }> = [
  { key: "workDays", label: "Ngày công" },
  { key: "dayHours", label: "Ca ngày" },
  { key: "dayOvertime", label: "TC ngày" },
  { key: "nightHours", label: "Ca đêm" },
  { key: "nightOvertime", label: "TC đêm" },
  { key: "sundayDay", label: "CN ngày" },
  { key: "sundayNight", label: "CN đêm" },
  { key: "holidayDay", label: "Lễ ngày" },
  { key: "holidayNight", label: "Lễ đêm" },
];

const numberOrDash = (value: number | undefined) => (value ? formatNumber(value, 2) : "–");

/** Tiền chuyên cần của một người; "–" là không được. */
const bonusOf = ({ hoursOff }: CompanyRow) =>
  hoursOff !== null && hasDiligenceBonus(hoursOff) ? `${formatNumber(DILIGENCE_BONUS)} đ` : "–";

export const NoAccount = () => <StatusBadge label="Chưa gắn tài khoản" tone="warning" />;

const CheckDays = ({ days }: { days?: number[] }) =>
  days?.length ? <span className="block text-xs font-medium text-amber-800">Cần xem ngày {days.join(", ")}</span> : null;

export default function CompanyTimesheetTable({
  rows,
  detailPath,
}: {
  rows: CompanyRow[];
  /** Trang chi tiết của một dòng, vd. "/timesheet/row". */
  detailPath: string;
}) {
  const rowHref = (row: CompanyRow) => `${detailPath}/${row.id}`;
  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        {rows.map((row) => (
          <li key={row.id}>
            <Link href={rowHref(row)} prefetch={false} className="flex items-center justify-between gap-3 px-4 py-3 active:bg-slate-50">
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-900">{row.employee_name}</span>
                <span className="block truncate text-xs text-slate-500">
                  {[row.employee_code, row.section].filter(Boolean).join(" · ")}
                </span>
                <span className="block text-xs text-slate-500">
                  Nghỉ {formatNumber(row.hoursOff ?? 0, 2)} giờ · Chuyên cần {bonusOf(row)}
                </span>
                <CheckDays days={row.checkDays} />
                {!row.user_id && <span className="mt-1 block"><NoAccount /></span>}
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-base font-bold text-slate-900">{numberOrDash(row.totals?.workDays)}</span>
                <span className="block text-[11px] text-slate-500">ngày công</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      <div className="isolate hidden max-h-[75vh] overflow-auto md:block" tabIndex={0} role="region" aria-label="Bảng công công ty">
        <table className="min-w-full text-sm">
          <thead className="text-xs font-bold text-slate-600">
            <tr>
              <th scope="col" className="sticky left-0 top-0 z-30 after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-slate-200 bg-slate-50 px-4 py-3 text-left">Nhân viên</th>
              {COLUMNS.map(({ key, label }) => (
                <th key={key} scope="col" className="sticky top-0 z-20 bg-slate-50 whitespace-nowrap px-3 py-3 text-right">{label}</th>
              ))}
              <th scope="col" className="sticky top-0 z-20 bg-slate-50 whitespace-nowrap px-3 py-3 text-right">Giờ nghỉ</th>
              <th scope="col" className="sticky top-0 z-20 bg-slate-50 whitespace-nowrap px-3 py-3 text-right">Chuyên cần</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row) => (
              <tr key={row.id} className="group hover:bg-slate-50">
                <td className="sticky left-0 z-10 after:absolute after:inset-y-0 after:right-0 after:w-px after:bg-slate-200 bg-white px-4 py-2.5 group-hover:bg-slate-50">
                  <Link href={rowHref(row)} prefetch={false} className="whitespace-nowrap font-semibold text-emerald-800 hover:underline">
                    {row.employee_name}
                  </Link>
                  <p className="whitespace-nowrap text-xs text-slate-500">
                    {[row.employee_code, row.section].filter(Boolean).join(" · ")}
                  </p>
                  <CheckDays days={row.checkDays} />
                  {!row.user_id && <NoAccount />}
                </td>
                {COLUMNS.map(({ key }) => (
                  <td key={key} className={`whitespace-nowrap px-3 py-2.5 text-right tabular-nums ${key === "workDays" ? "font-bold text-slate-900" : "text-slate-700"}`}>
                    {numberOrDash(row.totals?.[key])}
                  </td>
                ))}
                <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-700">
                  {numberOrDash(row.hoursOff ?? undefined)}
                </td>
                <td className="whitespace-nowrap px-3 py-2.5 text-right font-semibold tabular-nums text-emerald-800">
                  {bonusOf(row)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
