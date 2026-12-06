import { requireAuth } from "@/lib/auth/permissions";
import {
  getDashboardStats,
  getRecentActivities,
  getScopeReport,
  getHrAdvancedReport,
  getAbsenceTrend,
  type DashboardStats,
  type ScopeReport,
  type RecentActivityItem,
  type HrAdvancedReport,
  type AbsenceTrendItem,
  type AbsenceTrendGrouping,
  type DashboardLeaveStatus,
  type DashboardOutOfficeStatus,
  type DashboardStatusFilters,
} from "@/lib/dashboard/queries";
import {
  isDashboardLeaveStatus,
  isDashboardOutOfficeStatus,
  leaveReportStatusOptions,
} from "@/lib/dashboard/report-filter-options";
import {
  getDashboardDateFilterSelection,
  getVietnamCurrentDate,
} from "@/lib/dashboard/date-filter";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import {
  getPendingLeaveApprovalSummary,
  getPendingLeaveRequestsForApprover,
} from "@/lib/leave/queries";
import {
  getPendingOutOfficeApprovalSummary,
  getPendingOutOfficeRequestsForApprover,
} from "@/lib/out-office/queries";
import {
  canApproveWorkflowRequests,
  canApproveOutOfficeRequests,
  canSubmitPersonalRequests,
} from "@/lib/auth/roles";
import { getAbsenceCalendar } from "@/lib/dashboard/calendar";
import AbsenceCalendar from "@/components/dashboard/absence-calendar";
import AdvancedReportSection from "@/components/dashboard/advanced-report-section";
import ReportFilterForm from "@/components/dashboard/report-filter-form";
import Link from "next/link";
import {
  ArrowRight,
  Clock,
  CalendarDays,
  Plus,
  AlertCircle,
} from "lucide-react";

const emptyStats: DashboardStats = {
  myLeaveTotal: 0,
  myLeavePending: 0,
  myLeaveApproved: 0,
  myLeaveRejected: 0,
  myOutOfficeTotal: 0,
  myOutOfficePending: 0,
  myOutOfficeActive: 0,
  myOutOfficeRecorded: 0,
  myOutOfficeCompleted: 0,
};

const emptyReport: ScopeReport = {
  departments: [],
  totals: {
    leaveTotal: 0,
    leaveEmployees: 0,
    leaveFilteredEmployees: 0,
    leaveFilteredRequests: 0,
    leaveFilteredDays: 0,
    leavePendingEmployees: 0,
    leavePendingDays: 0,
    leavePending: 0,
    leavePendingManager: 0,
    leavePendingDirector: 0,
    leaveApproved: 0,
    leaveCompleted: 0,
    leaveRejected: 0,
    leaveCancelled: 0,
    leaveDays: 0,
    outOfficeTotal: 0,
    outOfficeEmployees: 0,
    outOfficeFilteredEmployees: 0,
    outOfficePending: 0,
    outOfficeApproved: 0,
    outOfficeCompleted: 0,
    outOfficeRejected: 0,
    outOfficeCancelled: 0,
    outOfficeHours: 0,
    outOfficeOutingRequests: 0,
    outOfficeWorkRequests: 0,
    outOfficePersonalRequests: 0,
    outOfficeLateArrivals: 0,
    outOfficeEarlyDepartures: 0,
    outOfficeLateEarlyHours: 0,
    lateEarlyPendingRequests: 0,
    lateEarlyApprovedRequests: 0,
    outOfficeOutingPending: 0,
    outOfficeOutingApproved: 0,
    outOfficeOutingCompleted: 0,
    outOfficeOutingRejected: 0,
  },
};

const emptyAdvancedReport: HrAdvancedReport = {
  topLeaveEmployees: [],
  longLeaveCount: 0,
  longLeaveRequests: [],
  lateOutOfficeDetails: [],
  lateOutOfficeReturns: 0,
  actualTracking: { completedCount: 0, onTimeCount: 0, lateCount: 0 },
};

const statusLabels: Record<string, { label: string; class: string }> = {
  PENDING: {
    label: "Chờ duyệt",
    class: "bg-amber-50 text-amber-800 border-amber-200",
  },
  APPROVED_BY_LEAD: {
    label: "Chờ Giám đốc",
    class: "bg-blue-50 text-blue-800 border-blue-200",
  },
  WAITING_FOR_DOC: {
    label: "Chờ nộp giấy",
    class: "bg-violet-50 text-violet-800 border-violet-200",
  },
  APPROVED: {
    label: "Chờ xác nhận ra/về",
    class: "bg-emerald-50 text-[#005a3c] border-emerald-200",
  },
  RECORDED: {
    label: "Đã ghi nhận (không cần duyệt)",
    class: "bg-violet-50 text-violet-800 border-violet-200",
  },
  COMPLETED: {
    label: "Hoàn tất",
    class: "bg-emerald-50 text-[#005a3c] border-emerald-200",
  },
  REJECTED: {
    label: "Từ chối",
    class: "bg-rose-50 text-rose-800 border-rose-200",
  },
  CANCELLED: {
    label: "Đã hủy",
    class: "bg-slate-50 text-slate-700 border-slate-200",
  },
};

// Số 0 hiển thị nhạt để các số có giá trị nổi bật hơn
function numberTone(value: number, tone = "text-slate-900") {
  return value === 0 ? "text-slate-600" : tone;
}

function StatusBadge({ status }: { status: string }) {
  const cfg = statusLabels[status] || {
    label: status,
    class: "bg-slate-50 text-slate-700 border-slate-200",
  };
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-sm font-semibold border ${cfg.class}`}
    >
      <span className="w-1.5 h-1.5 rounded-full mr-1.5 bg-current opacity-70"></span>
      {cfg.label}
    </span>
  );
}

function SectionHeading({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between pb-2 border-b border-slate-200/90">
      <div>
        <h2 className="text-base sm:text-lg font-bold text-slate-900">
          {title}
        </h2>
        {detail && (
          <p className="text-sm sm:text-base text-slate-500">{detail}</p>
        )}
      </div>
      {action}
    </div>
  );
}

function getTrendGrouping(
  dateFilter: ReturnType<typeof getDashboardDateFilterSelection>,
): AbsenceTrendGrouping {
  if (dateFilter.view === "day" || dateFilter.view === "week") {
    return "day";
  }
  if (dateFilter.view === "month") return "week";
  if (dateFilter.view === "year") return "month";
  if (dateFilter.view === "all") return "year";

  const spanDays =
    (Date.parse(`${dateFilter.toDate}T00:00:00Z`) -
      Date.parse(`${dateFilter.fromDate}T00:00:00Z`)) /
    (24 * 60 * 60 * 1000);
  if (spanDays <= 31) return "day";
  if (spanDays <= 365) return "month";
  return "year";
}

function ReportSection({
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
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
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

function PersonalSummary({ stats }: { stats: DashboardStats }) {
  return (
    <section className="space-y-4">
      <SectionHeading
        title="Đơn cá nhân của tôi"
        detail="Theo dõi nhanh tình trạng nghỉ phép và ra ngoài cá nhân"
        action={
          <div className="flex items-center gap-3 text-sm sm:text-base font-semibold">
            <Link
              href="/leave?tab=mine"
              className="text-[#005a3c] hover:underline"
            >
              Xem đơn nghỉ phép →
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* KPI Card 1: Nghỉ phép */}
        <Link
          href="/dashboard/details?type=leave&scope=mine&status=ALL"
          className="group bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 hover:border-emerald-300 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-100/80 text-[#005a3c] border border-emerald-200 flex items-center justify-center shrink-0">
                <CalendarDays className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-[#005a3c] transition-colors">
                  Đơn nghỉ phép
                </h3>
                <p className="text-sm text-slate-500">
                  Số đơn đã tạo trong năm
                </p>
              </div>
            </div>
            <span className="flex shrink-0 items-baseline gap-1 leading-none">
              <span
                className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(stats.myLeaveTotal)}`}
              >
                {stats.myLeaveTotal}
              </span>
              <span className="text-sm font-semibold text-slate-500">đơn</span>
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myLeavePending}
                </span>{" "}
                đang chờ
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-emerald-50 text-[#005a3c] border border-emerald-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myLeaveApproved}
                </span>{" "}
                đã duyệt
              </span>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#005a3c] group-hover:translate-x-1 transition-all" />
          </div>
        </Link>

        {/* KPI Card 2: Ra ngoài */}
        <Link
          href="/dashboard/details?type=out-office&scope=mine&status=ALL"
          className="group bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-blue-100/80 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                  Khai báo / đơn trong giờ làm
                </h3>
                <p className="text-sm text-slate-500">
                  Ra ngoài, đi muộn và về sớm
                </p>
              </div>
            </div>
            <span className="flex shrink-0 items-baseline gap-1 leading-none">
              <span
                className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(stats.myOutOfficeTotal)}`}
              >
                {stats.myOutOfficeTotal}
              </span>
              <span className="text-sm font-semibold text-slate-500">đơn</span>
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myOutOfficePending}
                </span>{" "}
                đang chờ
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-emerald-50 text-[#005a3c] border border-emerald-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myOutOfficeCompleted}
                </span>{" "}
                hoàn tất
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-violet-50 text-violet-700 border border-violet-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myOutOfficeRecorded}
                </span>{" "}
                đã ghi nhận
              </span>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-1 transition-all" />
          </div>
        </Link>
      </div>
    </section>
  );
}

function ApprovalQueue({
  leaveRequests,
  outOfficeRequests,
}: {
  leaveRequests: Array<{
    id: string;
    employee_name: string;
    start_date: string;
    end_date: string;
    duration_days: number;
  }>;
  outOfficeRequests: Array<{
    id: string;
    employee_name: string;
    request_date: string;
    start_time: string;
    end_time: string;
  }>;
}) {
  const leavePreview = leaveRequests.slice(0, 3);
  const outOfficePreview = outOfficeRequests.slice(0, 3);
  const total = leavePreview.length + outOfficePreview.length;
  if (total === 0) return null;

  return (
    <section className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-white rounded-2xl p-5 sm:p-6 shadow-xs border border-amber-200/90 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Hàng đợi phê duyệt cần xử lý
            </h2>
            <p className="text-sm text-slate-600">
              Đang hiển thị tối đa 3 đơn mỗi loại; mở hàng đợi để xem toàn bộ.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {leavePreview.length > 0 && (
            <Link
              href="/approvals/leave"
              className="px-3 py-1.5 text-sm font-bold rounded-lg bg-[#005a3c] text-white hover:bg-[#044e3f] shadow-xs transition-colors"
            >
              Duyệt nghỉ phép
            </Link>
          )}
          {outOfficePreview.length > 0 && (
            <Link
              href="/approvals/out-office"
              className="px-3 py-1.5 text-sm font-bold rounded-lg bg-slate-800 text-white hover:bg-slate-900 shadow-xs transition-colors"
            >
              Duyệt ra ngoài
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        {leavePreview.map((r) => (
          <Link
            key={r.id}
            href={`/leave/${r.id}`}
            className="p-3 bg-white rounded-xl border border-amber-200/70 hover:border-amber-400 hover:shadow-xs transition-all flex items-center justify-between"
          >
            <div>
              <p className="text-sm font-bold text-slate-900">
                {r.employee_name}
              </p>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Nghỉ phép: {r.start_date} → {r.end_date} ({r.duration_days}{" "}
                ngày)
              </p>
            </div>
            <span className="text-sm font-semibold text-[#005a3c] flex items-center gap-1">
              Xem đơn <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        ))}
        {outOfficePreview.map((r) => (
          <Link
            key={r.id}
            href={`/out-office/${r.id}`}
            className="p-3 bg-white rounded-xl border border-amber-200/70 hover:border-amber-400 hover:shadow-xs transition-all flex items-center justify-between"
          >
            <div>
              <p className="text-sm font-bold text-slate-900">
                {r.employee_name}
              </p>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Ra ngoài: {r.request_date} ({r.start_time} - {r.end_time})
              </p>
            </div>
            <span className="text-sm font-semibold text-blue-700 flex items-center gap-1">
              Xem đơn <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}

function ApprovalNotice({
  leaveCount,
  outOfficeCount,
}: {
  leaveCount: number;
  outOfficeCount: number;
}) {
  const total = leaveCount + outOfficeCount;
  if (total === 0) return null;

  return (
    <section
      role="status"
      className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div>
          <p className="font-bold text-amber-950">
            Có {total} đơn cần bạn xử lý
          </p>
          <p className="text-sm text-amber-800">
            {leaveCount > 0 && `${leaveCount} nghỉ phép`}
            {leaveCount > 0 && outOfficeCount > 0 && " · "}
            {outOfficeCount > 0 && `${outOfficeCount} ra ngoài`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {leaveCount > 0 && (
          <Link
            href="/approvals/leave"
            className="rounded-lg bg-[#005a3c] px-3 py-2 text-sm font-bold text-white hover:bg-[#044e3f]"
          >
            Duyệt nghỉ phép
          </Link>
        )}
        {outOfficeCount > 0 && (
          <Link
            href="/approvals/out-office"
            className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold text-white hover:bg-slate-900"
          >
            Duyệt ra ngoài
          </Link>
        )}
      </div>
    </section>
  );
}

function PersonalActivity({
  activities,
}: {
  activities: RecentActivityItem[];
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Đơn của tôi</h2>
          <p className="text-sm text-slate-500">
            Theo dõi các đơn nghỉ phép và ra ngoài gần đây
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <Link
            href="/leave?tab=mine"
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50"
          >
            Xem đơn nghỉ phép
          </Link>
          <Link
            href="/out-office?tab=mine"
            className="rounded-lg border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50"
          >
            Xem đơn ra ngoài
          </Link>
        </div>
      </div>
      {activities.length === 0 ? (
        <p className="rounded-lg bg-slate-50 p-6 text-center text-sm text-slate-500">
          Chưa có đơn nào gần đây.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="border-y border-slate-100 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Loại đơn</th>
                <th className="px-3 py-3">Thời gian</th>
                <th className="px-3 py-3">Trạng thái</th>
                <th className="px-3 py-3">Cập nhật</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activities.map((item) => (
                <tr key={`${item.type}-${item.id}`}>
                  <td className="px-3 py-3 font-semibold text-slate-800">
                    <Link href={item.link} className="hover:underline">
                      {item.type === "LEAVE" ? "Nghỉ phép" : "Ra ngoài"}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-slate-600">
                    <span className="block">{item.dateInfo}</span>
                    <span className="block max-w-sm truncate text-xs text-slate-400">
                      {item.title}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={item.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                    {new Intl.DateTimeFormat("vi-VN", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                      timeZone: "Asia/Ho_Chi_Minh",
                    }).format(new Date(item.createdAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams?: {
    from?: string;
    to?: string;
    view?: string;
    dayDate?: string;
    weekDate?: string;
    month?: string;
    year?: string;
    leaveStatus?: string;
    outOfficeStatus?: string;
  };
}) {
  const user = await requireAuth();
  const currentDateVN = getVietnamCurrentDate();
  const dateFilter = getDashboardDateFilterSelection(searchParams);
  const reportFrom = dateFilter.fromDate || undefined;
  const reportTo = dateFilter.toDate || undefined;
  const groupBy = getTrendGrouping(dateFilter);
  const statusFilters: DashboardStatusFilters = {
    leaveStatus: isDashboardLeaveStatus(searchParams?.leaveStatus)
      ? searchParams.leaveStatus
      : "ALL",
    outOfficeStatus: isDashboardOutOfficeStatus(searchParams?.outOfficeStatus)
      ? searchParams.outOfficeStatus
      : "ALL",
  };

  const isAccountant = user.role === "ACCOUNTANT";
  const isAdmin = user.role === "ADMIN";
  const isDirector = user.role === "DIRECTOR";
  const isManager = user.role === "MANAGER";
  const isTeamLead = user.role === "TEAM_LEAD";
  const isApprover = canApproveWorkflowRequests(user.role);
  const isOutOfficeApprover = canApproveOutOfficeRequests(user.role);
  const canSubmit = canSubmitPersonalRequests(user.role);
  const hasPersonalDashboard = canSubmit;
  const needsReport =
    isAdmin || isTeamLead || isManager || isDirector || isAccountant;
  const scopeLabel = getUserDataScopeLabel(user);
  const calendarFrom = `${currentDateVN.slice(0, 7)}-01`;
  const calendarTo = `${currentDateVN.slice(0, 7)}-${String(
    new Date(
      Date.UTC(
        Number(currentDateVN.slice(0, 4)),
        Number(currentDateVN.slice(5, 7)),
        0,
      ),
    ).getUTCDate(),
  ).padStart(2, "0")}`;
  const [
    stats,
    recentActivities,
    pendingLeaves,
    pendingOutOffices,
    pendingLeaveSummary,
    pendingOutOfficeSummary,
    scopeReport,
    advancedReport,
    absenceItems,
    trend,
  ] = await Promise.all([
    hasPersonalDashboard
      ? getDashboardStats(user)
      : Promise.resolve(emptyStats),
    hasPersonalDashboard
      ? getRecentActivities(user)
      : Promise.resolve([] as RecentActivityItem[]),
    isApprover
      ? getPendingLeaveRequestsForApprover(user, { limit: 3, offset: 0 })
      : Promise.resolve([]),
    isOutOfficeApprover
      ? getPendingOutOfficeRequestsForApprover(user, { limit: 3, offset: 0 })
      : Promise.resolve([]),
    isApprover
      ? getPendingLeaveApprovalSummary(user)
      : Promise.resolve({ total: 0, firstLevel: 0, finalLevel: 0 }),
    isOutOfficeApprover
      ? getPendingOutOfficeApprovalSummary(user)
      : Promise.resolve({ total: 0 }),
    needsReport
      ? getScopeReport(user, reportFrom, reportTo, statusFilters)
      : Promise.resolve(emptyReport),
    needsReport
      ? getHrAdvancedReport(user, reportFrom, reportTo, statusFilters)
      : Promise.resolve(emptyAdvancedReport),
    !needsReport
      ? getAbsenceCalendar(user, calendarFrom, calendarTo)
      : Promise.resolve([]),
    needsReport
      ? getAbsenceTrend(user, reportFrom, reportTo, groupBy, statusFilters)
      : Promise.resolve([] as AbsenceTrendItem[]),
  ]);

  const roleDescription = isAccountant
    ? "Theo dõi toàn công ty · Xác nhận nhân viên đã quay lại sau khi ra ngoài"
    : user.role === "SECURITY"
      ? "Xác nhận thời điểm nhân viên bắt đầu ra ngoài"
      : isAdmin
        ? "Toàn quyền hệ thống · Quản trị nhân sự và xử lý đơn toàn công ty"
        : isDirector
          ? "Giám sát toàn công ty · Theo dõi và tạo đơn cá nhân"
          : isManager
            ? `Quản lý phê duyệt & Đơn phòng ban ${user.department_name || ""}`
            : "Cổng thông tin gửi đơn nghỉ phép & đơn ra ngoài cá nhân";

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Welcome Hero Card */}
      <div className="relative overflow-hidden bg-gradient-to-r from-emerald-900 via-[#005a3c] to-teal-800 rounded-2xl p-6 sm:p-8 text-white shadow-md">
        <div className="relative z-10 flex flex-col md:flex-row md:items-center md:justify-between gap-5">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-2">
              <span className="px-2.5 py-0.5 rounded-full text-sm font-bold bg-white/20 text-white backdrop-blur-xs">
                {user.position || "Chưa cập nhật chức vụ"}
              </span>
              {user.department_name && (
                <span className="text-sm text-emerald-100 font-medium">
                  {user.department_name}
                </span>
              )}
            </div>
            <h1 className="text-2xl sm:text-3xl font-black tracking-tight">
              Xin chào, {user.full_name}
            </h1>
            <p className="mt-1 text-sm sm:text-base text-emerald-100 max-w-xl">
              {roleDescription}
            </p>
          </div>

          {canSubmit && (
            <div className="flex items-center gap-3 flex-wrap">
              <Link
                href="/leave/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-[#005a3c] font-bold text-sm sm:text-base hover:bg-emerald-50 shadow-sm transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo đơn nghỉ phép</span>
              </Link>
              <Link
                href="/out-office/new"
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-800/80 text-white border border-emerald-400/40 font-bold text-sm sm:text-base hover:bg-emerald-800 transition-all"
              >
                <Clock className="w-4 h-4" />
                <span>Ra ngoài / Đi muộn / Về sớm</span>
              </Link>
            </div>
          )}
        </div>

        {/* Subtle decorative background circles */}
        <div className="absolute -right-12 -bottom-12 w-48 h-48 rounded-full bg-white/5 pointer-events-none" />
        <div className="absolute right-36 -top-12 w-32 h-32 rounded-full bg-white/5 pointer-events-none" />
      </div>

      <ApprovalNotice
        leaveCount={pendingLeaveSummary.total}
        outOfficeCount={pendingOutOfficeSummary.total}
      />

      {isAccountant && (
        <div className="bg-amber-50 border border-amber-200/90 rounded-xl p-4 text-sm sm:text-base text-amber-900 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">Chế độ đối soát số liệu Kế toán</p>
            <p className="mt-0.5 text-sm text-amber-700">
              Báo cáo bên dưới hiển thị số liệu tổng hợp toàn công ty. Để xem
              chi tiết từng đơn, hãy mở mục{" "}
              <Link href="/leave?tab=scope" className="font-semibold underline">
                Nghỉ phép
              </Link>{" "}
              hoặc{" "}
              <Link
                href="/out-office?tab=scope"
                className="font-semibold underline"
              >
                Ra ngoài
              </Link>
              .
            </p>
          </div>
        </div>
      )}

      {/* Reports if manager/director/accountant */}
      {needsReport && (
        <ReportSection
          report={scopeReport}
          scopeLabel={scopeLabel}
          reportFrom={reportFrom}
          reportTo={reportTo}
          leaveStatus={statusFilters.leaveStatus}
          outOfficeStatus={statusFilters.outOfficeStatus}
          dateFilter={dateFilter}
        />
      )}

      {needsReport && (
        <AdvancedReportSection
          report={advancedReport}
          scopeReport={scopeReport}
          trend={trend}
          trendGrouping={groupBy}
          reportFrom={reportFrom}
          reportTo={reportTo}
          statusFilters={statusFilters}
        />
      )}

      {/* Approvals Queue if approver */}
      {(isApprover || isOutOfficeApprover) && (
        <ApprovalQueue
          leaveRequests={pendingLeaves}
          outOfficeRequests={pendingOutOffices}
        />
      )}

      {!needsReport && <AbsenceCalendar items={absenceItems} />}

      {/* Personal KPI stats */}
      {hasPersonalDashboard && !needsReport && (
        <PersonalSummary stats={stats} />
      )}

      {/* Recent activities */}
      {hasPersonalDashboard && (
        <PersonalActivity activities={recentActivities} />
      )}
    </div>
  );
}
