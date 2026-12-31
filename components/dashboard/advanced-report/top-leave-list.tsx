import { UsersRound } from "lucide-react";
import Link from "next/link";
import type { HrAdvancedReport } from "@/lib/dashboard/queries";
import { formatNumber } from "@/lib/date-time";
import EmptyState from "@/components/shared/empty-state";
import { buildReportLinks, type ReportFilter } from "./report-links";

/** Những người nghỉ nhiều ngày nhất trong kỳ. */
export default function TopLeaveList({
  report,
  filter,
}: {
  report: HrAdvancedReport;
  filter: ReportFilter;
}) {
  const { statusFilters } = filter;
  const links = buildReportLinks(filter);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 xl:col-span-5">
      <div className="mb-4 flex items-center gap-2">
        <UsersRound className="h-4 w-4 text-emerald-700" />
        <div>
          <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
            Nghỉ nhiều nhất
          </h2>
          <p className="mt-1 text-[13px] text-slate-500">
            {statusFilters.leaveStatus === "ALL"
              ? "Xếp theo tổng ngày nghỉ đã duyệt trong kỳ."
              : "Xếp theo tổng ngày nghỉ có trạng thái đã chọn."}
          </p>
        </div>
      </div>
      {report.topLeaveEmployees.length === 0 ? (
        <EmptyState variant="inline" title="Chưa có dữ liệu trong kỳ." />
      ) : (
        <div className="space-y-1">
          <div className="grid grid-cols-[1.3rem_minmax(0,1fr)_3.5rem_2.5rem] gap-2 rounded-lg bg-slate-50 px-2 py-2 text-xs uppercase text-slate-500">
            <span>#</span>
            <span>Nhân viên</span>
            <span className="text-right">Ngày</span>
            <span className="text-right">Đơn</span>
          </div>
          {report.topLeaveEmployees.map((item, index) => (
            <Link
              key={item.employeeId}
              href={links.leaves({ employeeId: item.employeeId })}
              className="grid grid-cols-[1.3rem_minmax(0,1fr)_3.5rem_2.5rem] items-center gap-2 border-b border-slate-100 px-2 py-3 text-sm hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
            >
              <span className="text-slate-400">{index + 1}</span>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-slate-800">
                  {item.employeeName}
                </span>
                <span className="block truncate text-xs text-slate-500">
                  {item.departmentName}
                </span>
              </span>
              <span className="text-right text-base font-black tabular-nums text-slate-900">
                {formatNumber(item.leaveDays, 1)}
              </span>
              <span className="text-right text-base font-semibold tabular-nums text-slate-600">
                {formatNumber(item.leaveRequests)}
              </span>
            </Link>
          ))}
        </div>
      )}
      {report.topLeaveEmployeeTotal > report.topLeaveEmployees.length && (
        <div className="mt-3 flex flex-col items-center justify-between gap-2 border-t border-slate-100 pt-3 sm:flex-row">
          <p className="text-xs text-slate-500">
            Đang hiện {formatNumber(report.topLeaveEmployees.length)}/
            {formatNumber(report.topLeaveEmployeeTotal)} người
          </p>
          <Link
            href={links.leaveRanking()}
            className="w-full rounded-lg border border-emerald-200 px-4 py-3 mouse:py-2 text-center text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50 sm:w-auto"
          >
            Xem tất cả ({formatNumber(report.topLeaveEmployeeTotal)})
          </Link>
        </div>
      )}
    </section>
  );
}
