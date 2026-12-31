import { CalendarDays } from "lucide-react";
import Link from "next/link";
import type { HrAdvancedReport } from "@/lib/dashboard/queries";
import { formatIsoDateRangeVN, formatNumber } from "@/lib/date-time";
import { numberTone } from "@/components/dashboard/home/shared";
import EmptyState from "@/components/shared/empty-state";
import { buildReportLinks, type ReportFilter } from "./report-links";

/** Các đơn nghỉ trên 2 ngày làm việc trong kỳ. */
export default function LongLeaveList({
  report,
  filter,
}: {
  report: HrAdvancedReport;
  filter: ReportFilter;
}) {
  const { statusFilters } = filter;
  const links = buildReportLinks(filter);

  return (
    <section
      className={`rounded-2xl border bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 xl:col-span-7 ${
        report.longLeaveCount > 0
          ? "border-amber-200/80 border-t-4 border-t-amber-500"
          : "border-slate-200/80"
      }`}
    >
      <div className="mb-4 flex items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
            Đơn nghỉ trên 2 ngày
          </h2>
          <p className="mt-2 flex flex-wrap items-baseline gap-x-2 leading-none">
            <span
              className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(report.longLeaveCount, "text-amber-700")}`}
            >
              {formatNumber(report.longLeaveCount)}
            </span>
            <span className="text-sm font-semibold text-slate-500">
              đơn · ngày làm việc
            </span>
          </p>
        </div>
        <Link
          href={links.longLeaves()}
          className="inline-flex min-h-11 mouse:min-h-0 shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-emerald-800 hover:underline"
        >
          Xem danh sách <CalendarDays className="h-4 w-4 text-amber-600" />
        </Link>
      </div>
      {report.longLeaveRequests.length === 0 ? (
        <EmptyState variant="inline" title="Chưa có đơn phù hợp trong kỳ." />
      ) : (
        <>
          {/* Mobile: dạng thẻ */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {report.longLeaveRequests.map((item) => (
              <li key={item.id} className="py-3">
                <Link
                  href={links.leaveRequest(item.id)}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">
                      {item.employeeName}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {item.departmentName}
                    </p>
                    <p className="mt-1 whitespace-nowrap text-xs tabular-nums text-slate-600">
                      {formatIsoDateRangeVN(item.startDate, item.endDate, " – ")}
                    </p>
                  </div>
                  <p className="shrink-0 whitespace-nowrap text-right text-base font-black tabular-nums text-slate-900">
                    {formatNumber(item.durationDays, 1)} ngày
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Nhân viên</th>
                  <th className="px-3 py-2.5">Phòng ban</th>
                  <th className="px-3 py-2.5">Khoảng nghỉ</th>
                  <th className="px-3 py-2.5 text-right">Ngày</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.longLeaveRequests.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-3 font-semibold text-slate-800">
                      <Link href={links.leaveRequest(item.id)} className="hover:underline">
                        {item.employeeName}
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-slate-500">
                      {item.departmentName}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-600">
                      {formatIsoDateRangeVN(item.startDate, item.endDate, " – ")}
                    </td>
                    <td className="px-3 py-3 text-right text-base font-black tabular-nums text-slate-900">
                      {formatNumber(item.durationDays, 1)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="mt-4 text-xs text-slate-400">
        {statusFilters.leaveStatus === "ALL"
          ? "Chỉ tính các đơn nghỉ phép đã được duyệt."
          : "Đơn nghỉ phép có trạng thái đã chọn."}
      </p>
    </section>
  );
}
