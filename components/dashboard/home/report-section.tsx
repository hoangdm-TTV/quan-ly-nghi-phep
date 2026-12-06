import Link from "next/link";
import type {
  ScopeReport,
  DashboardLeaveStatus,
  DashboardOutOfficeStatus,
} from "@/lib/dashboard/queries";
import { leaveReportStatusOptions } from "@/lib/dashboard/report-filter-options";
import type { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";
import ReportFilterForm from "@/components/dashboard/report-filter-form";
import { numberTone } from "@/components/dashboard/home/shared";

export default function ReportSection({
  report,
  scopeLabel,
  reportFrom,
  reportTo,
  leaveStatus,
  outOfficeStatus,
  dateFilter,
}: {
  report: ScopeReport;
  scopeLabel: string;
  reportFrom?: string;
  reportTo?: string;
  leaveStatus: DashboardLeaveStatus;
  outOfficeStatus: DashboardOutOfficeStatus;
  dateFilter: ReturnType<typeof getDashboardDateFilterSelection>;
}) {
  const { totals } = report;
  const isFilteringLeaveStatus = leaveStatus !== "ALL";
  const selectedLeaveStatusLabel =
    leaveReportStatusOptions.find((option) => option.value === leaveStatus)
      ?.label || "Tất cả";
  const leaveDetailStatus = leaveStatus === "ALL" ? "ALL" : leaveStatus;
  const leaveEmployeeCount = totals.leaveFilteredEmployees;
  const leaveRequestCount = totals.leaveFilteredRequests;
  const leaveDays = isFilteringLeaveStatus
    ? totals.leaveFilteredDays
    : totals.leaveDays;
  const outOfficeDetailsHref = () => {
    const params = new URLSearchParams({
      type: "out-office",
      status: outOfficeStatus,
      scope: "report",
    });
    if (reportFrom) params.set("from", reportFrom);
    if (reportTo) params.set("to", reportTo);
    return `/dashboard/details?${params.toString()}`;
  };
  const lateEarlyDetailsHref = () => {
    const params = new URLSearchParams({
      type: "out-office",
      status: outOfficeStatus,
      scope: "report",
      lateEarly: "1",
    });
    if (reportFrom) params.set("from", reportFrom);
    if (reportTo) params.set("to", reportTo);
    return `/dashboard/details?${params.toString()}`;
  };
  const leaveDetailsHref = () => {
    const params = new URLSearchParams({
      type: "leave",
      status: leaveDetailStatus,
      scope: "report",
    });
    if (reportFrom) params.set("from", reportFrom);
    if (reportTo) params.set("to", reportTo);
    return `/dashboard/details?${params.toString()}`;
  };
  const leaveRequestDetails = isFilteringLeaveStatus
    ? [selectedLeaveStatusLabel]
    : [
        `${totals.leaveApproved} đã duyệt · ${totals.leavePending} chờ duyệt`,
        `${totals.leaveRejected} từ chối`,
      ];
  const outOfficeRequestCount = totals.outOfficeOutingRequests;
  const lateEarlyRequestCount =
    totals.outOfficeLateArrivals + totals.outOfficeEarlyDepartures;
  return (
    <section className="space-y-4">
      <div className="flex flex-col gap-3">
        <div>
          <h1 className="text-xl font-black text-slate-900 sm:text-2xl">
            Tổng quan
          </h1>
          <p className="text-sm text-slate-500 sm:text-base">
            Tình hình nghỉ phép và ra ngoài theo kỳ · {scopeLabel}
          </p>
        </div>
        <ReportFilterForm
          {...dateFilter}
          leaveStatus={leaveStatus}
          outOfficeStatus={outOfficeStatus}
        />
      </div>
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Nhân viên nghỉ phép",
            value: leaveEmployeeCount,
            unit: "người",
            detail: [
              `${totals.leaveEmployees} đã duyệt · ${totals.leavePendingEmployees ?? 0} chờ duyệt`,
              `Ngày nghỉ: ${totals.leaveFilteredDays.toLocaleString("vi-VN")} tổng`,
              `Đã duyệt ${leaveDays.toLocaleString("vi-VN")} · Chờ ${(totals.leavePendingDays ?? 0).toLocaleString("vi-VN")}`,
            ],
            color: "text-blue-800 bg-blue-100",
            href: leaveDetailsHref(),
          },
          {
            label: "Đơn nghỉ phép",
            value: leaveRequestCount,
            unit: "đơn",
            detail: leaveRequestDetails,
            color: "text-emerald-800 bg-emerald-100",
            href: leaveDetailsHref(),
          },
          {
            label: "Đơn ra ngoài",
            value: outOfficeRequestCount,
            unit: "lượt",
            detail: [
              `${totals.outOfficeWorkRequests} việc công · ${totals.outOfficePersonalRequests} việc riêng`,
              `${(totals.outOfficeOutingApproved ?? 0) + (totals.outOfficeOutingCompleted ?? 0)} đã duyệt/hoàn tất · ${totals.outOfficeOutingPending ?? 0} chờ duyệt`,
              `${totals.outOfficeOutingRejected ?? 0} từ chối`,
            ],
            color: "text-amber-800 bg-amber-100",
            href: outOfficeDetailsHref(),
          },
          {
            label: "Đi muộn / Về sớm",
            value: lateEarlyRequestCount,
            unit: "lượt",
            detail: [
              `${totals.outOfficeLateArrivals} đi muộn · ${totals.outOfficeEarlyDepartures} về sớm`,
              `${totals.lateEarlyApprovedRequests ?? 0} đã ghi nhận · ${totals.lateEarlyPendingRequests ?? 0} chờ duyệt`,
            ],
            color: "text-violet-800 bg-violet-100",
            href: lateEarlyDetailsHref(),
          },
        ].map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className="flex h-full min-h-40 rounded-2xl border border-slate-300 bg-white p-3 shadow-sm transition hover:-translate-y-0.5 hover:border-emerald-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 sm:p-5"
          >
            <div className="flex w-full items-start gap-2 sm:gap-3">
              <span
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-lg sm:h-10 sm:w-10 ${item.color}`}
              >
                <span className="h-2 w-2 rounded-full bg-current" />
              </span>
              <div className="min-w-0">
                <p className="min-h-8 text-xs font-bold uppercase leading-4 tracking-wide text-slate-700">
                  {item.label}
                </p>
                <p className="mt-2 flex flex-wrap items-baseline gap-x-1.5 leading-none">
                  <span
                    className={`text-4xl font-black tabular-nums tracking-tight sm:text-5xl ${numberTone(item.value)}`}
                  >
                    {item.value.toLocaleString("vi-VN")}
                  </span>
                  <span className="text-sm font-semibold text-slate-700 sm:text-base">
                    {item.unit}
                  </span>
                </p>
                <div className="mt-1.5 min-h-8 space-y-0.5 text-[13px] font-medium leading-4 text-slate-600">
                  {item.detail.map((line) => (
                    <p key={line}>{line}</p>
                  ))}
                </div>
              </div>
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
