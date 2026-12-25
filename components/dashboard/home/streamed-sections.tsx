import type { SafeUser } from "@/lib/types/user";
import {
  canApproveOutOfficeRequests,
  canApproveWorkflowRequests,
  canConfirmOutOfficeDepartures,
  canConfirmOutOfficeReturns,
} from "@/lib/auth/roles";
import { getPendingLeaveRequestsForApprover } from "@/lib/leave/queries";
import {
  getPendingOutOfficeDepartureConfirmations,
  getPendingOutOfficeRequestsForApprover,
  getPendingOutOfficeReturnConfirmations,
} from "@/lib/out-office/queries";
import { getAbsenceCalendar } from "@/lib/dashboard/calendar";
import type { getCachedDashboardReports } from "@/lib/dashboard/cached-reports";
import AbsenceCalendar from "@/components/dashboard/absence-calendar";
import AdvancedReportSection from "@/components/dashboard/advanced-report-section";
import ApprovalQueue from "@/components/dashboard/home/approval-queue";
import ReportSection from "@/components/dashboard/home/report-section";
import {
  SkeletonBox,
  SkeletonCard,
  SkeletonRegion,
} from "@/components/shared/skeleton";

/**
 * Các khối nặng của trang tổng quan: mỗi khối tự chờ dữ liệu, đặt trong <Suspense>
 * riêng ở page.tsx để phần còn lại của trang hiện trước.
 */

/** Hai khối báo cáo dùng chung một lần tải nên nhận promise thay vì tự gọi lại. */
type ReportsPromise = ReturnType<typeof getCachedDashboardReports>;

export async function StreamedReport({
  reports,
  ...props
}: { reports: ReportsPromise } & Omit<
  React.ComponentProps<typeof ReportSection>,
  "report"
>) {
  const { scopeReport } = await reports;
  return <ReportSection report={scopeReport} {...props} />;
}

export async function StreamedAdvancedReport({
  reports,
  ...props
}: { reports: ReportsPromise } & Omit<
  React.ComponentProps<typeof AdvancedReportSection>,
  "report" | "scopeReport" | "trend"
>) {
  const { scopeReport, advancedReport, trend } = await reports;
  return (
    <AdvancedReportSection
      report={advancedReport}
      scopeReport={scopeReport}
      trend={trend}
      {...props}
    />
  );
}

export async function StreamedApprovalQueue({ user }: { user: SafeUser }) {
  const page = { limit: 3, offset: 0 };
  const [leaves, outOffices, departures, returns] = await Promise.all([
    canApproveWorkflowRequests(user)
      ? getPendingLeaveRequestsForApprover(user, page)
      : [],
    canApproveOutOfficeRequests(user)
      ? getPendingOutOfficeRequestsForApprover(user, page)
      : [],
    canConfirmOutOfficeDepartures(user)
      ? getPendingOutOfficeDepartureConfirmations(user, page)
      : [],
    canConfirmOutOfficeReturns(user)
      ? getPendingOutOfficeReturnConfirmations(user, page)
      : [],
  ]);
  return (
    <ApprovalQueue
      leaveRequests={leaves}
      outOfficeRequests={outOffices}
      departureRequests={departures}
      returnRequests={returns}
    />
  );
}

export async function StreamedAbsenceCalendar({
  user,
  from,
  to,
}: {
  user: SafeUser;
  from: string;
  to: string;
}) {
  return (
    <AbsenceCalendar items={await getAbsenceCalendar(user, from, to)} compact />
  );
}

export function ReportSkeleton() {
  return (
    <SkeletonRegion label="Đang tải báo cáo…" className="space-y-4">
      <SkeletonBox className="h-8 w-40 rounded-lg" />
      <SkeletonBox className="h-11 w-full rounded-xl" />
      {/* Cùng lưới và chiều cao tối thiểu với 4 thẻ trong ReportSection. */}
      <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2 xl:grid-cols-4">
        {Array.from({ length: 4 }, (_, index) => (
          <SkeletonBox key={index} className="h-40 rounded-2xl" />
        ))}
      </div>
    </SkeletonRegion>
  );
}

export function CardSkeleton({ label, rows }: { label: string; rows?: number }) {
  return (
    <SkeletonRegion label={label}>
      <SkeletonCard rows={rows} />
    </SkeletonRegion>
  );
}
