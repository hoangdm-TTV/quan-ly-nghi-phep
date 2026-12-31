import { Suspense } from "react";
import Link from "next/link";
import { Clock, Plus, AlertCircle } from "lucide-react";
import { requireAuth } from "@/lib/auth/permissions";
import {
  getDashboardStats,
  getRecentActivities,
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
import { canSubmitPersonalRequests, hasRole } from "@/lib/auth/roles";
import { getApprovalCounts } from "@/lib/dashboard/approval-counts";
import { getCachedDashboardReports } from "@/lib/dashboard/cached-reports";
import PersonalSummary from "@/components/dashboard/home/personal-summary";
import ApprovalNotice from "@/components/dashboard/home/approval-notice";
import OngoingOutings from "@/components/dashboard/home/ongoing-outings";
import HourlyCheckCard from "@/components/hourly-checks/home-card";
import PersonalActivity from "@/components/dashboard/home/personal-activity";
import MobileCollapse from "@/components/shared/mobile-collapse";
import PushReminder from "@/components/notifications/push-reminder";
import { getOngoingOutings } from "@/lib/out-office/queries";
import {
  CardSkeleton,
  ReportSkeleton,
  StreamedAbsenceCalendar,
  StreamedAdvancedReport,
  StreamedApprovalQueue,
  StreamedReport,
} from "@/components/dashboard/home/streamed-sections";
import { getTrendGrouping } from "@/components/dashboard/home/shared";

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
  const hasPersonalDashboard = canSubmitPersonalRequests(user);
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
  // Thẻ cá nhân chỉ có mốc đầu, không có mốc cuối: đơn đã xin cho năm sau vẫn phải hiện.
  const yearStart = `${currentDateVN.slice(0, 4)}-01-01`;

  // Báo cáo phạm vi: cache theo phạm vi dữ liệu + bộ lọc + phiên bản dữ liệu.
  // Bắt đầu tải ngay nhưng không chờ ở đây: các khối trong <Suspense> tự chờ.
  const reports = needsReport
    ? getCachedDashboardReports(
        user,
        reportFrom,
        reportTo,
        groupBy,
        statusFilters,
      )
    : null;
  // Lỗi vẫn tới khối đang chờ (error.tsx); chỉ tránh "unhandledRejection" nếu
  // promise hỏng trước khi khối đó kịp render.
  reports?.catch(() => undefined);

  // Phần nhẹ, hiện trước: số đơn cần xử lý (dùng chung query với layout) và đơn cá nhân.
  const [counts, stats, recentActivities, ongoingOutings] = await Promise.all([
    getApprovalCounts(user),
    // Thẻ tổng hợp cá nhân chỉ có ở giao diện không có báo cáo.
    hasPersonalDashboard && !needsReport ? getDashboardStats(user, yearStart) : null,
    hasPersonalDashboard ? getRecentActivities(user) : null,
    hasPersonalDashboard ? getOngoingOutings(user.id) : [],
  ]);
  const hasPendingWork = Object.values(counts).some((count) => count > 0);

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

  // Trong lúc tải danh sách đã có ngay số đơn và nút mở hàng đợi. Không có đơn chờ thì bỏ hẳn khối.
  const approvalQueue = hasPendingWork && (
    <Suspense
      fallback={
        <ApprovalNotice
          leaveCount={counts.leave}
          outOfficeCount={counts.outOffice}
          departureCount={counts.outOfficeDepartures}
          returnCount={counts.outOfficeReturns}
        />
      }
    >
      <StreamedApprovalQueue user={user} />
    </Suspense>
  );
  const personalActivity = recentActivities && (
    <PersonalActivity activities={recentActivities} />
  );

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Compact Greeting Strip */}
      <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-brand via-[#06573d] to-[#0c4e46] px-5 py-4 sm:px-7 sm:py-5 text-white shadow-sm">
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
            <p className="mt-0.5 hidden max-w-2xl text-sm text-emerald-100/90 sm:block">
              {roleDescription}
            </p>
          </div>

          {/* Mobile quick actions (desktop đã có trên Header) */}
          {hasPersonalDashboard && (
            <div className="flex items-center gap-2.5 flex-wrap sm:hidden">
              <Link
                href="/leave/new"
                className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white text-brand font-bold text-sm hover:bg-emerald-50 shadow-xs transition-all"
              >
                <Plus className="w-4 h-4" />
                <span>Tạo đơn nghỉ phép</span>
              </Link>
              <Link
                href="/out-office/new"
                className="inline-flex min-h-11 items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 text-white border border-white/25 font-semibold text-sm hover:bg-white/20 transition-all"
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

      <HourlyCheckCard userId={user.id} />

      <OngoingOutings outings={ongoingOutings} />

      {approvalQueue}

      {hasPendingWork && (
        <PushReminder reason="Bật thông báo để biết ngay khi có đơn cần bạn xử lý" />
      )}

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

      {reports ? (
        <>
          <Suspense fallback={<ReportSkeleton />}>
            <StreamedReport
              reports={reports}
              scopeLabel={scopeLabel}
              reportFrom={reportFrom}
              reportTo={reportTo}
              leaveStatus={statusFilters.leaveStatus}
              outOfficeStatus={statusFilters.outOfficeStatus}
              dateFilter={dateFilter}
            />
          </Suspense>
          <MobileCollapse label="Báo cáo chi tiết">
            <Suspense
              fallback={<CardSkeleton label="Đang tải báo cáo chi tiết…" rows={6} />}
            >
              <StreamedAdvancedReport
                reports={reports}
                trendGrouping={groupBy}
                reportFrom={reportFrom}
                reportTo={reportTo}
                statusFilters={statusFilters}
              />
            </Suspense>
          </MobileCollapse>
          {personalActivity}
        </>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 xl:col-span-8 space-y-6">
            {stats && <PersonalSummary stats={stats} yearStart={yearStart} />}
            {personalActivity}
          </div>
          <div className="lg:col-span-5 xl:col-span-4">
            <Suspense
              fallback={<CardSkeleton label="Đang tải lịch vắng mặt…" rows={4} />}
            >
              <StreamedAbsenceCalendar
                user={user}
                from={calendarFrom}
                to={calendarTo}
              />
            </Suspense>
          </div>
        </div>
      )}
    </div>
  );
}
