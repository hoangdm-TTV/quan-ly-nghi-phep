import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import type {
  ScopeReport,
  DashboardLeaveStatus,
  DashboardOutOfficeStatus,
} from "@/lib/dashboard/queries";
import { leaveReportStatusOptions } from "@/lib/dashboard/report-filter-options";
import type { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";
import ReportFilterForm from "@/components/dashboard/report-filter-form";
import MobileCollapse from "@/components/shared/mobile-collapse";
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
  // Đang lọc theo trạng thái thì số chính đã là số đơn đúng trạng thái đó: ẩn badge "chờ".
  const isFilteringOutOfficeStatus = outOfficeStatus !== "ALL";
  const selectedLeaveStatusLabel =
    leaveReportStatusOptions.find((option) => option.value === leaveStatus)
      ?.label || "Tất cả";
  const leaveDetailStatus = leaveStatus === "ALL" ? "ALL" : leaveStatus;
  const leaveEmployeeCount = totals.leaveFilteredEmployees;
  const leaveRequestCount = totals.leaveFilteredRequests;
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
        <MobileCollapse
          label="Lọc theo kỳ, trạng thái"
          defaultOpen={
            dateFilter.view !== "all" || isFilteringLeaveStatus || isFilteringOutOfficeStatus
          }
        >
          <ReportFilterForm
            {...dateFilter}
            leaveStatus={leaveStatus}
            outOfficeStatus={outOfficeStatus}
          />
        </MobileCollapse>
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          {
            label: "Nhân viên nghỉ phép",
            value: leaveEmployeeCount,
            unit: "người",
            detail: [
              `${totals.leaveEmployees} đã duyệt · ${totals.leavePendingEmployees ?? 0} chờ duyệt`,
              `Ngày nghỉ: ${totals.leaveFilteredDays.toLocaleString("vi-VN")} tổng`,
              `Đã duyệt ${totals.leaveDays.toLocaleString("vi-VN")} · Chờ ${(totals.leavePendingDays ?? 0).toLocaleString("vi-VN")}`,
            ],
            color: "text-blue-700 bg-blue-500/10",
            valueColor: "text-blue-700",
            accentBorder: "border-t-blue-500",
            pendingCount: isFilteringLeaveStatus
              ? 0
              : (totals.leavePendingEmployees ?? 0),
            href: leaveDetailsHref(),
          },
          {
            label: "Đơn nghỉ phép",
            value: leaveRequestCount,
            unit: "đơn",
            detail: leaveRequestDetails,
            color: "text-brand bg-emerald-500/10",
            valueColor: "text-brand",
            accentBorder: "border-t-brand",
            pendingCount: isFilteringLeaveStatus ? 0 : totals.leavePending,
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
            color: "text-amber-700 bg-amber-500/10",
            valueColor: "text-amber-700",
            accentBorder: "border-t-amber-500",
            pendingCount: isFilteringOutOfficeStatus
              ? 0
              : (totals.outOfficeOutingPending ?? 0),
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
            color: "text-violet-700 bg-violet-500/10",
            valueColor: "text-violet-700",
            accentBorder: "border-t-violet-500",
            pendingCount: isFilteringOutOfficeStatus
              ? 0
              : (totals.lateEarlyPendingRequests ?? 0),
            href: lateEarlyDetailsHref(),
          },
        ].map((item) => (
          <Link
            key={item.label}
            href={item.href}
            className={`group flex h-full rounded-2xl min-[420px]:min-h-40 border border-slate-200/80 border-t-4 ${item.accentBorder} bg-white p-3 shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition hover:-translate-y-0.5 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-700 sm:p-5`}
          >
            <div className="flex w-full items-start gap-2 sm:gap-3">
              <span
                className={`mt-0.5 hidden h-8 w-8 shrink-0 min-[420px]:flex items-center justify-center rounded-xl text-lg sm:h-10 sm:w-10 ${item.color}`}
              >
                <span className="h-2 w-2 rounded-full bg-current" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex items-start justify-between gap-1.5">
                  <p className="min-h-8 text-xs font-bold uppercase leading-4 tracking-wide text-slate-700">
                    {item.label}
                  </p>
                  <ArrowUpRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-slate-600" />
                </div>
                <div className="mt-2 flex flex-wrap items-baseline gap-x-1.5 gap-y-1 leading-none">
                  <span
                    className={`text-4xl font-black tabular-nums tracking-tight sm:text-5xl ${numberTone(item.value, item.valueColor)}`}
                  >
                    {item.value.toLocaleString("vi-VN")}
                  </span>
                  <span className="text-sm font-semibold text-slate-700 sm:text-base">
                    {item.unit}
                  </span>
                  {item.pendingCount > 0 && (
                    <span className="inline-flex items-center rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                      {item.pendingCount} chờ
                    </span>
                  )}
                </div>
                <div className="mt-1.5 hidden min-h-8 space-y-0.5 text-[13px] min-[420px]:block font-medium leading-4 text-slate-600">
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
