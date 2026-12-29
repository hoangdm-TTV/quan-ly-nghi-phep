import Link from "next/link";
import {
  LATE_EARLY_FLAG_THRESHOLD,
  type AttendanceReport,
  type AttendanceReportPeriod,
  type ReportFilters,
  type ReportGrouping,
} from "@/lib/reports/types";
import { reportOutOfficeHref } from "@/lib/reports/links";
import { formatNumber } from "@/lib/date-time";
import PeriodBarChart from "./period-bar-chart";
import {
  EmptyRow,
  ReportCard,
  SummaryTiles,
  formatMinutes,
  tdClass,
  tdNumClass,
  thClass,
  thNumClass,
} from "./shared";

const groupingLabel = { day: "ngày", week: "tuần", month: "tháng" } as const;

const WEEKDAYS = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Bảng chi tiết theo kỳ (thu gọn mặc định), chỉ liệt kê kỳ có số liệu. */
export function AttendancePeriodTable({
  periods,
  grouping,
}: {
  periods: AttendanceReportPeriod[];
  grouping: ReportGrouping;
}) {
  const rows = periods.filter((p) => p.outing + p.late + p.early > 0);
  if (rows.length === 0) return null;
  const total = rows.reduce(
    (sum, p) => ({
      outing: sum.outing + p.outing,
      outingWork: sum.outingWork + p.outingWork,
      outingPersonal: sum.outingPersonal + p.outingPersonal,
      late: sum.late + p.late,
      early: sum.early + p.early,
      minutes: sum.minutes + p.minutes,
    }),
    { outing: 0, outingWork: 0, outingPersonal: 0, late: 0, early: 0, minutes: 0 },
  );
  const labelOf = (p: AttendanceReportPeriod) =>
    grouping === "day"
      ? `${WEEKDAYS[new Date(`${p.fromDate}T00:00:00.000Z`).getUTCDay()]} ${p.label}`
      : p.label;

  return (
    <details className="group mt-3 border-t border-slate-100 pt-3">
      <summary className="cursor-pointer select-none text-sm font-semibold text-emerald-800 hover:underline">
        Xem bảng chi tiết theo kỳ ({rows.length} kỳ có số liệu)
      </summary>
      <div className="mt-3 overflow-x-auto">
        <table className="w-full min-w-[560px]">
          <thead className="border-b border-slate-200">
            <tr>
              <th className={thClass}>Kỳ</th>
              <th className={thNumClass}>Ra ngoài (công/riêng)</th>
              <th className={thNumClass}>Đi muộn</th>
              <th className={thNumClass}>Về sớm</th>
              <th className={thNumClass}>Tổng giờ</th>
              <th className={thNumClass}>Số người</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((p) => (
              <tr key={p.key}>
                <td className={tdClass}>
                  <Link
                    href={reportOutOfficeHref(p.fromDate, p.toDate)}
                    className="relative font-semibold text-emerald-800 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline mouse:after:hidden"
                  >
                    {labelOf(p)}
                  </Link>
                </td>
                <td className={`${tdNumClass} text-blue-700`}>
                  {p.outing}
                  <span className="ml-1 text-xs font-normal text-slate-500">
                    ({p.outingWork}/{p.outingPersonal})
                  </span>
                </td>
                <td className={`${tdNumClass} text-amber-700`}>{p.late || "–"}</td>
                <td className={`${tdNumClass} text-rose-700`}>{p.early || "–"}</td>
                <td className={tdNumClass}>{formatMinutes(p.minutes)}</td>
                <td className={tdNumClass}>{p.employees}</td>
              </tr>
            ))}
          </tbody>
          <tfoot className="border-t-2 border-slate-200">
            <tr>
              <td className={`${tdClass} font-bold`}>Tổng</td>
              <td className={`${tdNumClass} text-blue-700`}>
                {total.outing}
                <span className="ml-1 text-xs font-normal text-slate-500">
                  ({total.outingWork}/{total.outingPersonal})
                </span>
              </td>
              <td className={`${tdNumClass} text-amber-700`}>{total.late}</td>
              <td className={`${tdNumClass} text-rose-700`}>{total.early}</td>
              <td className={tdNumClass}>{formatMinutes(total.minutes)}</td>
              <td className={tdNumClass} />
            </tr>
          </tfoot>
        </table>
      </div>
    </details>
  );
}

export default function AttendanceReportView({
  report,
  filters,
  departmentHref,
}: {
  report: AttendanceReport;
  filters: ReportFilters;
  /** Link lọc trang báo cáo theo một phòng ban. */
  departmentHref: (departmentId: string) => string;
}) {
  const { summary, periods, departments, teams, people } = report;
  const { fromDate, toDate } = filters;

  return (
    <div className="space-y-4">
      <SummaryTiles
        tiles={[
          {
            label: "Ra ngoài",
            value: formatNumber(summary.outing),
            hint: `Việc công ${summary.outingWork} · Việc riêng ${summary.outingPersonal}`,
            tone: "blue",
          },
          { label: "Đi muộn", value: formatNumber(summary.late), tone: summary.late ? "amber" : "slate" },
          { label: "Về sớm", value: formatNumber(summary.early), tone: summary.early ? "rose" : "slate" },
          {
            label: "Tổng thời gian",
            value: formatMinutes(summary.minutes),
            hint: `${summary.employees} người · ${summary.lateReturns} lượt về trễ`,
          },
        ]}
      />

      <ReportCard
        title="Theo thời gian"
        description={`Số lượt theo ${groupingLabel[filters.grouping]} · bấm vào cột để xem đơn`}
      >
        <PeriodBarChart
          periods={periods}
          series={[
            { label: "Ra ngoài", color: "bg-blue-500", textColor: "text-blue-700", values: periods.map((p) => p.outing) },
            { label: "Đi muộn", color: "bg-amber-500", textColor: "text-amber-700", values: periods.map((p) => p.late) },
            { label: "Về sớm", color: "bg-rose-500", textColor: "text-rose-700", values: periods.map((p) => p.early) },
          ]}
          unit=" lượt"
          layout="grouped"
          hrefFor={(period) => reportOutOfficeHref(period.fromDate, period.toDate)}
        />
        <AttendancePeriodTable periods={periods} grouping={filters.grouping} />
      </ReportCard>

      <ReportCard title="Theo phòng ban" description="Bấm tên phòng để xem team bên trong">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={thClass}>Phòng ban</th>
                <th className={thNumClass}>Số người</th>
                <th className={thNumClass}>Ra ngoài</th>
                <th className={thNumClass}>Đi muộn</th>
                <th className={thNumClass}>Về sớm</th>
                <th className={thNumClass}>Tổng giờ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {departments.length === 0 ? (
                <EmptyRow colSpan={6} />
              ) : (
                departments.map((department) => (
                  <tr key={department.departmentId ?? "none"}>
                    <td className={tdClass}>
                      {department.departmentId ? (
                        <Link
                          href={departmentHref(department.departmentId)}
                          className="relative font-semibold text-emerald-800 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline mouse:after:hidden"
                        >
                          {department.departmentName}
                        </Link>
                      ) : (
                        <span className="font-semibold">{department.departmentName}</span>
                      )}
                    </td>
                    <td className={tdNumClass}>{department.employees}</td>
                    <td className={`${tdNumClass} text-blue-700`}>{department.outing}</td>
                    <td className={`${tdNumClass} text-amber-700`}>{department.late}</td>
                    <td className={`${tdNumClass} text-rose-700`}>{department.early}</td>
                    <td className={tdNumClass}>{formatMinutes(department.minutes)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ReportCard>

      <ReportCard title="Theo team">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={thClass}>Team</th>
                <th className={thNumClass}>Số người</th>
                <th className={thNumClass}>Ra ngoài</th>
                <th className={thNumClass}>Đi muộn</th>
                <th className={thNumClass}>Về sớm</th>
                <th className={thNumClass}>Tổng giờ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {teams.length === 0 ? (
                <EmptyRow colSpan={6} />
              ) : (
                teams.map((team) => (
                  <tr key={team.teamId ?? `none:${team.departmentName}`}>
                    <td className={tdClass}>
                      <p className="font-semibold">{team.teamName}</p>
                      <p className="text-xs text-slate-500">{team.departmentName}</p>
                    </td>
                    <td className={tdNumClass}>{team.employees}</td>
                    <td className={`${tdNumClass} text-blue-700`}>{team.outing}</td>
                    <td className={`${tdNumClass} text-amber-700`}>{team.late}</td>
                    <td className={`${tdNumClass} text-rose-700`}>{team.early}</td>
                    <td className={tdNumClass}>{formatMinutes(team.minutes)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ReportCard>

      <ReportCard
        title="Theo từng người"
        description={`Tô màu: đi muộn + về sớm từ ${LATE_EARLY_FLAG_THRESHOLD} lần/tháng trở lên · bấm số để xem đơn`}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={thClass}>Nhân viên</th>
                <th className={thNumClass}>Ra ngoài</th>
                <th className={thNumClass}>Đi muộn</th>
                <th className={thNumClass}>Về sớm</th>
                <th className={thNumClass}>Tổng giờ</th>
                <th className={thNumClass}>Về trễ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {people.length === 0 ? (
                <EmptyRow colSpan={6} />
              ) : (
                people.map((person) => (
                  <tr key={person.employeeId} className={person.flagged ? "bg-amber-50" : undefined}>
                    <td className={tdClass}>
                      <Link
                        href={reportOutOfficeHref(fromDate, toDate, { employeeId: person.employeeId })}
                        className="relative font-semibold text-emerald-800 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline mouse:after:hidden"
                      >
                        {person.employeeName}
                      </Link>
                      {person.flagged && (
                        <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                          Cần nhắc nhở
                        </span>
                      )}
                      <p className="text-xs text-slate-500">
                        {person.teamName} · {person.departmentName}
                      </p>
                    </td>
                    <td className={`${tdNumClass} text-blue-700`}>{person.outing}</td>
                    <td className={`${tdNumClass} text-amber-700`}>
                      {person.late + person.early > 0 ? (
                        <Link
                          href={reportOutOfficeHref(fromDate, toDate, {
                            employeeId: person.employeeId,
                            lateEarly: true,
                          })}
                          className="hover:underline"
                        >
                          {person.late}
                        </Link>
                      ) : (
                        person.late
                      )}
                    </td>
                    <td className={`${tdNumClass} text-rose-700`}>{person.early}</td>
                    <td className={tdNumClass}>{formatMinutes(person.minutes)}</td>
                    <td className={tdNumClass}>{person.lateReturns || "–"}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ReportCard>
    </div>
  );
}
