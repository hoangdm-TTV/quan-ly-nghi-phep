import Link from "next/link";
import {
  LATE_EARLY_FLAG_THRESHOLD,
  type AttendanceReport,
  type ReportFilters,
} from "@/lib/reports/types";
import { reportOutOfficeHref } from "@/lib/reports/links";
import PeriodBarChart from "./period-bar-chart";
import {
  EmptyRow,
  ReportCard,
  SummaryTiles,
  formatMinutes,
  formatNumber,
  tdClass,
  tdNumClass,
  thClass,
  thNumClass,
} from "./shared";

const groupingLabel = { day: "ngày", week: "tuần", month: "tháng" } as const;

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
            { label: "Ra ngoài", color: "bg-blue-500", values: periods.map((p) => p.outing) },
            { label: "Đi muộn", color: "bg-amber-500", values: periods.map((p) => p.late) },
            { label: "Về sớm", color: "bg-rose-500", values: periods.map((p) => p.early) },
          ]}
          unit=" lượt"
          hrefFor={(period) => reportOutOfficeHref(period.fromDate, period.toDate)}
        />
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
                          className="font-semibold text-emerald-800 hover:underline"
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
                        className="font-semibold text-emerald-800 hover:underline"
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
