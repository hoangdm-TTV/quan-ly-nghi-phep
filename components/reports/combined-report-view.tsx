import Link from "next/link";
import type { CombinedGroupRow, CombinedReport } from "@/lib/reports/combine";
import { reportLeaveHref, reportOutOfficeHref } from "@/lib/reports/links";
import { formatShortDate } from "@/lib/reports/period";
import {
  LATE_EARLY_FLAG_THRESHOLD,
  type AttendanceReport,
  type LeaveReport,
  type ReportFilters,
} from "@/lib/reports/types";
import { formatNumber } from "@/lib/date-time";
import PeriodBarChart from "./period-bar-chart";
import { AttendancePeriodTable } from "./attendance-report-view";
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

const MAX_DATES_SHOWN = 6;
const groupingLabel = { day: "ngày", week: "tuần", month: "tháng" } as const;

function GroupTable({
  label,
  rows,
  hrefFor,
}: {
  label: string;
  rows: CombinedGroupRow[];
  hrefFor?: (id: string) => string;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px]">
        <thead className="border-b border-slate-200">
          <tr>
            <th className={thClass}>{label}</th>
            <th className={thNumClass}>Nhân sự</th>
            <th className={thNumClass}>Người nghỉ</th>
            <th className={thNumClass}>Ngày nghỉ</th>
            <th className={thNumClass}>Ra ngoài</th>
            <th className={thNumClass}>Đi muộn</th>
            <th className={thNumClass}>Về sớm</th>
            <th className={thNumClass}>Tổng giờ</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {rows.length === 0 ? (
            <EmptyRow colSpan={8} />
          ) : (
            rows.map((row) => (
              <tr key={row.id ?? `none:${row.subName ?? row.name}`}>
                <td className={tdClass}>
                  {hrefFor && row.id ? (
                    <Link
                      href={hrefFor(row.id)}
                      className="relative font-semibold text-emerald-800 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline mouse:after:hidden"
                    >
                      {row.name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{row.name}</span>
                  )}
                  {row.subName && <p className="text-xs text-slate-500">{row.subName}</p>}
                </td>
                <td className={tdNumClass}>{row.headcount || "–"}</td>
                <td className={tdNumClass}>{row.leaveEmployees}</td>
                <td className={`${tdNumClass} text-emerald-700`}>{formatNumber(row.leaveDays)}</td>
                <td className={`${tdNumClass} text-blue-700`}>{row.outing}</td>
                <td className={`${tdNumClass} text-amber-700`}>{row.late}</td>
                <td className={`${tdNumClass} text-rose-700`}>{row.early}</td>
                <td className={tdNumClass}>{formatMinutes(row.minutes)}</td>
              </tr>
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export default function CombinedReportView({
  leave,
  attendance,
  combined,
  filters,
  departmentHref,
}: {
  leave: LeaveReport;
  attendance: AttendanceReport;
  combined: CombinedReport;
  filters: ReportFilters;
  /** Link lọc trang báo cáo theo một phòng ban. */
  departmentHref: (departmentId: string) => string;
}) {
  const { fromDate, toDate } = filters;
  const periodsLabel = groupingLabel[filters.grouping];

  return (
    <div className="space-y-4">
      <SummaryTiles
        tiles={[
          {
            label: "Ngày nghỉ",
            value: formatNumber(leave.summary.leaveDays),
            hint: `${leave.summary.employees} người · ${leave.summary.requests} đơn`,
            tone: "emerald",
          },
          {
            label: "Ra ngoài",
            value: formatNumber(attendance.summary.outing),
            hint: `Tổng ${formatMinutes(attendance.summary.minutes)} (cả ĐM/VS)`,
            tone: "blue",
          },
          {
            label: "Đi muộn",
            value: formatNumber(attendance.summary.late),
            tone: attendance.summary.late ? "amber" : "slate",
          },
          {
            label: "Về sớm",
            value: formatNumber(attendance.summary.early),
            tone: attendance.summary.early ? "rose" : "slate",
          },
        ]}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ReportCard title="Ngày nghỉ" description={`Theo ${periodsLabel} · bấm cột để xem đơn`}>
          <PeriodBarChart
            periods={leave.periods}
            series={[
              {
                label: "Ngày nghỉ",
                color: "bg-emerald-500",
                values: leave.periods.map((p) => p.leaveDays),
              },
            ]}
            unit=" ngày"
            hrefFor={(period) => reportLeaveHref(period.fromDate, period.toDate)}
          />
        </ReportCard>
        <ReportCard
          title="Ra ngoài · Đi muộn · Về sớm"
          description={`Số lượt theo ${periodsLabel} · bấm cột để xem đơn`}
        >
          <PeriodBarChart
            periods={attendance.periods}
            series={[
              { label: "Ra ngoài", color: "bg-blue-500", textColor: "text-blue-700", values: attendance.periods.map((p) => p.outing) },
              { label: "Đi muộn", color: "bg-amber-500", textColor: "text-amber-700", values: attendance.periods.map((p) => p.late) },
              { label: "Về sớm", color: "bg-rose-500", textColor: "text-rose-700", values: attendance.periods.map((p) => p.early) },
            ]}
            unit=" lượt"
            layout="grouped"
            hrefFor={(period) => reportOutOfficeHref(period.fromDate, period.toDate)}
          />
          <AttendancePeriodTable periods={attendance.periods} grouping={filters.grouping} />
        </ReportCard>
      </div>

      <ReportCard title="Theo phòng ban" description="Bấm tên phòng để xem team bên trong">
        <GroupTable label="Phòng ban" rows={combined.departments} hrefFor={departmentHref} />
      </ReportCard>

      <ReportCard title="Theo team">
        <GroupTable label="Team" rows={combined.teams} />
      </ReportCard>

      <ReportCard
        title="Theo từng người"
        description={`Tô màu: đi muộn + về sớm từ ${LATE_EARLY_FLAG_THRESHOLD} lần/tháng · bấm số để xem đơn · ½ = nửa ngày`}
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px]">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={thClass}>Nhân viên</th>
                <th className={thNumClass}>Ngày nghỉ</th>
                <th className={thClass}>Các ngày nghỉ</th>
                <th className={thNumClass}>Ra ngoài</th>
                <th className={thNumClass}>Đi muộn</th>
                <th className={thNumClass}>Về sớm</th>
                <th className={thNumClass}>Tổng giờ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {combined.people.length === 0 ? (
                <EmptyRow colSpan={7} />
              ) : (
                combined.people.map((person) => {
                  const shown = person.dates.slice(0, MAX_DATES_SHOWN);
                  const more = person.dates.length - shown.length;
                  const lateEarlyHref = reportOutOfficeHref(fromDate, toDate, {
                    employeeId: person.employeeId,
                    lateEarly: true,
                  });
                  return (
                    <tr
                      key={person.employeeId}
                      className={person.flagged ? "bg-amber-50" : undefined}
                    >
                      <td className={tdClass}>
                        <span className="font-semibold">{person.employeeName}</span>
                        {person.flagged && (
                          <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                            Cần nhắc nhở
                          </span>
                        )}
                        <p className="text-xs text-slate-500">
                          {person.teamName} · {person.departmentName}
                        </p>
                      </td>
                      <td className={`${tdNumClass} text-emerald-700`}>
                        {person.leaveDays ? (
                          <Link
                            href={reportLeaveHref(fromDate, toDate, person.employeeId)}
                            className="hover:underline"
                          >
                            {formatNumber(person.leaveDays)}
                          </Link>
                        ) : (
                          "–"
                        )}
                      </td>
                      <td className={`${tdClass} text-xs text-slate-600`}>
                        {shown
                          .map((d) => `${formatShortDate(d.date)}${d.days < 1 ? " (½)" : ""}`)
                          .join(", ")}
                        {more > 0 && ` … +${more} ngày`}
                      </td>
                      <td className={`${tdNumClass} text-blue-700`}>
                        {person.outing ? (
                          <Link
                            href={reportOutOfficeHref(fromDate, toDate, {
                              employeeId: person.employeeId,
                            })}
                            className="hover:underline"
                          >
                            {person.outing}
                          </Link>
                        ) : (
                          "–"
                        )}
                      </td>
                      <td className={`${tdNumClass} text-amber-700`}>
                        {person.late ? (
                          <Link href={lateEarlyHref} className="hover:underline">
                            {person.late}
                          </Link>
                        ) : (
                          "–"
                        )}
                      </td>
                      <td className={`${tdNumClass} text-rose-700`}>
                        {person.early ? (
                          <Link href={lateEarlyHref} className="hover:underline">
                            {person.early}
                          </Link>
                        ) : (
                          "–"
                        )}
                      </td>
                      <td className={tdNumClass}>
                        {person.minutes ? formatMinutes(person.minutes) : "–"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </ReportCard>
    </div>
  );
}
