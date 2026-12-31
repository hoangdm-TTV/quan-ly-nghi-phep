import { Clock3 } from "lucide-react";
import Link from "next/link";
import type { HrAdvancedReport, ScopeReport } from "@/lib/dashboard/queries";
import { formatNumber } from "@/lib/date-time";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import { numberTone } from "@/components/dashboard/home/shared";
import LateReturnList from "./late-return-list";
import { buildReportLinks, type ReportFilter } from "./report-links";

/** Đơn ra ngoài: tổng số, đã về, về muộn, tăng ca; bên dưới là danh sách về muộn. */
export default function OutOfficeTracking({
  report,
  scopeReport,
  filter,
}: {
  report: HrAdvancedReport;
  scopeReport: ScopeReport;
  filter: ReportFilter;
}) {
  const links = buildReportLinks(filter);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
        <div className="flex items-center gap-2">
          <Clock3 className="h-5 w-5 text-rose-600" />
          <div>
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
              Theo dõi đơn ra ngoài
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Giờ về là giờ Kế toán ghi nhận hoặc giờ chụp ảnh Timemark. Về
              sau 18:00 không tính về muộn mà tính tăng ca.
            </p>
          </div>
        </div>
        <div className="grid w-full grid-cols-3 gap-2 text-center sm:flex sm:w-auto sm:flex-wrap sm:text-right">
          <Link
            href={links.allOutOffices()}
            className="rounded-lg px-2 py-1 transition sm:min-w-24 hover:bg-slate-50"
          >
            <p
              className={`text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(scopeReport.totals.outOfficeTotal, "text-blue-700")}`}
            >
              {formatNumber(scopeReport.totals.outOfficeTotal)}
            </p>
            <p className="mt-1.5 text-[13px] text-slate-500">đơn ra ngoài</p>
          </Link>
          <Link
            href={links.confirmedReturns()}
            className="rounded-lg px-2 py-1 transition sm:min-w-24 hover:bg-emerald-50"
          >
            <p
              className={`text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(report.actualTracking.completedCount, "text-emerald-700")}`}
            >
              {formatNumber(report.actualTracking.completedCount)}
            </p>
            <p className="mt-1.5 text-[13px] text-slate-500">đã xác nhận về</p>
          </Link>
          <Link
            href={links.lateReturns()}
            className={`rounded-xl px-2.5 py-1.5 transition sm:min-w-24 ${
              report.lateOutOfficeReturns > 0
                ? "border border-rose-200/80 bg-rose-500/5 hover:bg-rose-50"
                : "hover:bg-rose-50"
            }`}
          >
            <p
              className={`text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(report.lateOutOfficeReturns, "text-rose-700")}`}
            >
              {formatNumber(report.lateOutOfficeReturns)}
            </p>
            <p className="mt-1.5 text-[13px] text-slate-500">về muộn</p>
          </Link>
          <Link
            href={links.overtimeReturns()}
            // Mobile (lưới 3 cột): ô thứ 4 chiếm cả hàng để "3 giờ 2 phút" không gãy dòng.
            className="col-span-3 rounded-lg px-2 py-1 transition sm:min-w-24 hover:bg-indigo-50"
          >
            <p
              className={`whitespace-nowrap text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(report.actualTracking.overtimeMinutes, "text-indigo-700")}`}
            >
              {report.actualTracking.overtimeMinutes
                ? formatMinutesVN(report.actualTracking.overtimeMinutes)
                : "0"}
            </p>
            <p className="mt-1.5 text-[13px] text-slate-500">
              tăng ca ({formatNumber(report.actualTracking.overtimeCount)} đơn)
            </p>
            {report.actualTracking.returnWarningCount > 0 && (
              <p className="mt-0.5 text-[11px] font-semibold text-amber-700">
                {formatNumber(report.actualTracking.returnWarningCount)} đơn ảnh cần xem lại giờ
              </p>
            )}
          </Link>
        </div>
      </div>
      <LateReturnList report={report} filter={filter} />
    </section>
  );
}
