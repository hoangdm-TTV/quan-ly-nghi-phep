import { requireAuth } from "@/lib/auth/permissions";
import {
  getDashboardStats,
  getRecentActivities,
  emptyHrAdvancedReport,
  type DashboardStats,
  type ScopeReport,
  type RecentActivityItem,
  type HrAdvancedReport,
  type AbsenceTrendItem,
  type DashboardStatusFilters,
} from "@/lib/dashboard/queries";
import {
  isDashboardLeaveStatus,
  isDashboardOutOfficeStatus,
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
  getPendingOutOfficeDepartureConfirmations,
  getPendingOutOfficeDepartureConfirmationCount,
  getPendingOutOfficeReturnConfirmations,
  getPendingOutOfficeReturnConfirmationCount,
} from "@/lib/out-office/queries";
import {
  canApproveWorkflowRequests,
  canApproveOutOfficeRequests,
  canSubmitPersonalRequests,
  canConfirmOutOfficeDepartures,
  canConfirmOutOfficeReturns,
} from "@/lib/auth/roles";
import { hasRole } from "@/lib/auth/roles";
import { getAbsenceCalendar } from "@/lib/dashboard/calendar";
import { getCachedDashboardReports } from "@/lib/dashboard/cached-reports";
import AbsenceCalendar from "@/components/dashboard/absence-calendar";
import AdvancedReportSection from "@/components/dashboard/advanced-report-section";
import ReportSection from "@/components/dashboard/home/report-section";
import PersonalSummary from "@/components/dashboard/home/personal-summary";
import ApprovalQueue from "@/components/dashboard/home/approval-queue";
import ApprovalNotice from "@/components/dashboard/home/approval-notice";
import PersonalActivity from "@/components/dashboard/home/personal-activity";
import { getTrendGrouping } from "@/components/dashboard/home/shared";
import Link from "next/link";
import { Clock, Plus, AlertCircle } from "lucide-react";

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

const emptyAdvancedReport: HrAdvancedReport = emptyHrAdvancedReport;

export default async function DashboardPage(
  props: {
    searchParams?: Promise<{
      from?: string;
      to?: string;
      view?: string;
      dayDate?: string;
      weekDate?: string;
      month?: string;
      year?: string;
      leaveStatus?: string;
      outOfficeStatus?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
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

  const isAccountant = hasRole(user, "ACCOUNTANT");
  const isAdmin = hasRole(user, "ADMIN");
  const isDirector = hasRole(user, "DIRECTOR");
  const isManager = hasRole(user, "MANAGER");
  const isTeamLead = hasRole(user, "TEAM_LEAD");
  const isApprover = canApproveWorkflowRequests(user);
  const isOutOfficeApprover = canApproveOutOfficeRequests(user);
  const isDepartureConfirmer = canConfirmOutOfficeDepartures(user);
  const isReturnConfirmer = canConfirmOutOfficeReturns(user);
  const canSubmit = canSubmitPersonalRequests(user);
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
    reports,
    absenceItems,
    pendingDepartures,
    pendingDepartureCount,
    pendingReturns,
    pendingReturnCount,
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
    // Báo cáo phạm vi: cache theo phạm vi dữ liệu + bộ lọc + phiên bản dữ liệu.
    needsReport
      ? getCachedDashboardReports(
          user,
          reportFrom,
          reportTo,
          groupBy,
          statusFilters,
        )
      : Promise.resolve({
          scopeReport: emptyReport,
          advancedReport: emptyAdvancedReport,
          trend: [] as AbsenceTrendItem[],
        }),
    !needsReport
      ? getAbsenceCalendar(user, calendarFrom, calendarTo)
      : Promise.resolve([]),
    isDepartureConfirmer
      ? getPendingOutOfficeDepartureConfirmations(user, { limit: 3, offset: 0 })
      : Promise.resolve([]),
    isDepartureConfirmer
      ? getPendingOutOfficeDepartureConfirmationCount(user)
      : Promise.resolve(0),
    isReturnConfirmer
      ? getPendingOutOfficeReturnConfirmations(user, { limit: 3, offset: 0 })
      : Promise.resolve([]),
    isReturnConfirmer
      ? getPendingOutOfficeReturnConfirmationCount(user)
      : Promise.resolve(0),
  ]);

  const { scopeReport, advancedReport, trend } = reports;

  const roleDescription = isAccountant
    ? "Theo dõi toàn công ty · Xác nhận nhân viên đã quay lại sau khi ra ngoài"
    : hasRole(user, "SECURITY")
      ? "Xác nhận thời điểm nhân viên bắt đầu ra ngoài"
      : isAdmin
        ? "Toàn quyền hệ thống · Quản trị nhân sự và xử lý đơn toàn công ty"
        : isDirector
          ? "Giám sát toàn công ty · Theo dõi và tạo đơn cá nhân"
          : isManager
            ? `Quản lý phê duyệt & Đơn phòng ban ${user.department_name || ""}`
            : "Cổng thông tin gửi đơn nghỉ phép & đơn ra ngoài cá nhân";

  const hasApproverQueue =
    isApprover ||
    isOutOfficeApprover ||
    isDepartureConfirmer ||
    isReturnConfirmer;

  return (
    <div className="space-y-6">
      {/* Compact Greeting Strip */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-[#005a3c] via-[#06573d] to-[#0c4e46] px-5 py-4 sm:px-7 sm:py-5 text-white shadow-sm">
        <div className="relative z-10 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 flex-wrap mb-1.5">
              <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-white/15 text-white backdrop-blur-xs">
                {user.position || "Chưa cập nhật chức vụ"}
              </span>
              {user.department_name && (
                <span className="text-xs sm:text-sm text-emerald-100/90 font-medium">
                  • {user.department_name}
                </span>
              )}
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
              Xin chào, {user.full_name}
            </h1>
            <p className="mt-0.5 text-sm text-emerald-100/90 max-w-2xl">
              {roleDescription}
            </p>
          </div>

          {/* Mobile quick actions (desktop đã có trên Header) */}
          {canSubmit && (
            <div className="flex items-center gap-2.5 flex-wrap sm:hidden">
              <Link
                href="/leave/new"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-[#005a3c] font-bold text-sm hover:bg-emerald-50 shadow-xs transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo đơn nghỉ phép</span>
              </Link>
              <Link
                href="/out-office/new"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white border border-white/25 font-semibold text-sm hover:bg-white/20 transition-all"
              >
                <Clock className="w-4 h-4" />
                <span>Ra ngoài</span>
              </Link>
            </div>
          )}
        </div>

        {/* Subtle decorative background glow */}
        <div className="absolute -right-10 -bottom-10 w-40 h-40 rounded-full bg-white/5 pointer-events-none" />
      </div>

      <ApprovalNotice
        leaveCount={pendingLeaveSummary.total}
        outOfficeCount={pendingOutOfficeSummary.total}
        departureCount={pendingDepartureCount}
        returnCount={pendingReturnCount}
      />

      {isAccountant && (
        <div className="bg-amber-50 border border-amber-200/80 rounded-xl p-4 text-sm sm:text-base text-amber-900 flex items-start gap-3">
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

      {needsReport ? (
        <>
          {hasApproverQueue && (
            <ApprovalQueue
              leaveRequests={pendingLeaves}
              outOfficeRequests={pendingOutOffices}
              departureRequests={pendingDepartures}
              returnRequests={pendingReturns}
            />
          )}
          {hasPersonalDashboard && (
            <PersonalActivity activities={recentActivities} />
          )}
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {hasApproverQueue && (
              <ApprovalQueue
                leaveRequests={pendingLeaves}
                outOfficeRequests={pendingOutOffices}
                departureRequests={pendingDepartures}
                returnRequests={pendingReturns}
              />
            )}
            {hasPersonalDashboard && <PersonalSummary stats={stats} />}
            {hasPersonalDashboard && (
              <PersonalActivity activities={recentActivities} />
            )}
          </div>
          <div className="lg:col-span-5 xl:col-span-4">
            <AbsenceCalendar items={absenceItems} compact />
          </div>
        </div>
      )}
    </div>
  );
}
