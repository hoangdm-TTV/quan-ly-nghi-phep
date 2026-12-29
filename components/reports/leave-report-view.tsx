import Link from "next/link";
import type { LeaveReport, ReportFilters } from "@/lib/reports/types";
import { reportLeaveHref } from "@/lib/reports/links";
import { formatShortDate } from "@/lib/reports/period";
import { formatNumber } from "@/lib/date-time";
import PeriodBarChart from "./period-bar-chart";
import {
  EmptyRow,
  ReportCard,
  SummaryTiles,
  tdClass,
  tdNumClass,
  thClass,
  thNumClass,
} from "./shared";

const MAX_DATES_SHOWN = 8;

const groupingLabel = { day: "ngày", week: "tuần", month: "tháng" } as const;

export default function LeaveReportView({
  report,
  filters,
  departmentHref,
}: {
  report: LeaveReport;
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
          { label: "Số đơn nghỉ", value: formatNumber(summary.requests), tone: "emerald" },
          { label: "Tổng ngày nghỉ", value: formatNumber(summary.leaveDays), tone: "emerald" },
          { label: "Số người nghỉ", value: formatNumber(summary.employees) },
          {
            label: "Đơn đang chờ duyệt",
            value: formatNumber(summary.pendingRequests),
            hint: "Chưa tính vào báo cáo",
            tone: summary.pendingRequests ? "amber" : "slate",
          },
        ]}
      />

      <ReportCard
        title="Số ngày nghỉ theo thời gian"
        description={`Theo ${groupingLabel[filters.grouping]} · bấm vào cột để xem đơn`}
      >
        <PeriodBarChart
          periods={periods}
          series={[
            { label: "Ngày nghỉ", color: "bg-emerald-500", values: periods.map((p) => p.leaveDays) },
          ]}
          unit=" ngày"
          hrefFor={(period) => reportLeaveHref(period.fromDate, period.toDate)}
        />
      </ReportCard>

      <ReportCard
        title="Theo phòng ban"
        description="% quân số = số người nghỉ / số nhân sự đang làm · bấm tên phòng để xem team bên trong"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={thClass}>Phòng ban</th>
                <th className={thNumClass}>Nhân sự</th>
                <th className={thNumClass}>Người nghỉ</th>
                <th className={thNumClass}>% quân số</th>
                <th className={thNumClass}>Số đơn</th>
                <th className={thNumClass}>Ngày nghỉ</th>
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
                    <td className={tdNumClass}>{department.headcount || "–"}</td>
                    <td className={tdNumClass}>{department.employees}</td>
                    <td className={tdNumClass}>
                      {department.headcount
                        ? `${formatNumber((department.employees / department.headcount) * 100, 0)}%`
                        : "–"}
                    </td>
                    <td className={tdNumClass}>{department.requests}</td>
                    <td className={`${tdNumClass} text-emerald-700`}>
                      {formatNumber(department.leaveDays)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ReportCard>

      <ReportCard title="Theo team" description="% quân số = số người nghỉ / số nhân sự đang làm của team">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={thClass}>Team</th>
                <th className={thNumClass}>Nhân sự</th>
                <th className={thNumClass}>Người nghỉ</th>
                <th className={thNumClass}>% quân số</th>
                <th className={thNumClass}>Số đơn</th>
                <th className={thNumClass}>Ngày nghỉ</th>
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
                    <td className={tdNumClass}>{team.headcount || "–"}</td>
                    <td className={tdNumClass}>{team.employees}</td>
                    <td className={tdNumClass}>
                      {team.headcount
                        ? `${formatNumber((team.employees / team.headcount) * 100, 0)}%`
                        : "–"}
                    </td>
                    <td className={tdNumClass}>{team.requests}</td>
                    <td className={`${tdNumClass} text-emerald-700`}>
                      {formatNumber(team.leaveDays)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </ReportCard>

      <ReportCard
        title="Theo từng người"
        description="Sắp theo số ngày nghỉ · bấm tên để xem đơn · ½ = nghỉ nửa ngày"
      >
        <div className="overflow-x-auto">
          <table className="w-full min-w-[640px]">
            <thead className="border-b border-slate-200">
              <tr>
                <th className={thClass}>Nhân viên</th>
                <th className={thNumClass}>Số đơn</th>
                <th className={thNumClass}>Ngày nghỉ</th>
                <th className={thClass}>Các ngày nghỉ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {people.length === 0 ? (
                <EmptyRow colSpan={4} />
              ) : (
                people.map((person) => {
                  const shown = person.dates.slice(0, MAX_DATES_SHOWN);
                  const more = person.dates.length - shown.length;
                  return (
                    <tr key={person.employeeId}>
                      <td className={tdClass}>
                        <Link
                          href={reportLeaveHref(fromDate, toDate, person.employeeId)}
                          className="relative font-semibold text-emerald-800 after:absolute after:-inset-x-1 after:-inset-y-3 hover:underline mouse:after:hidden"
                        >
                          {person.employeeName}
                        </Link>
                        <p className="text-xs text-slate-500">
                          {person.teamName} · {person.departmentName}
                        </p>
                      </td>
                      <td className={tdNumClass}>{person.requests}</td>
                      <td className={`${tdNumClass} text-emerald-700`}>
                        {formatNumber(person.leaveDays)}
                      </td>
                      <td className={`${tdClass} text-xs text-slate-600`}>
                        {shown
                          .map((d) => `${formatShortDate(d.date)}${d.days < 1 ? " (½)" : ""}`)
                          .join(", ")}
                        {more > 0 && ` … +${more} ngày`}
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
