import { isUuid } from "@/lib/validation/uuid";
import QueueEmployeeFilter from "@/components/requests/queue-employee-filter";
import EmployeeRequestsLink, {
  uniqueEmployees,
} from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import { requireAuth } from "@/lib/auth/permissions";
import {
  canApproveWorkflowRequests,
  canSubmitPersonalRequests,
} from "@/lib/auth/roles";
import { redirect } from "next/navigation";
import {
  getPendingLeaveRequestsForApprover,
  getPendingLeaveApprovalSummary,
} from "@/lib/leave/queries";
import StatusBadge from "@/components/shared/status-badge";
import { leaveStatusDisplay } from "@/lib/requests/status-display";
import ApprovalActions from "@/components/leave/approval-actions";
import { formatDateTimeVN, formatIsoDateRangeVN } from "@/lib/date-time";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import Link from "next/link";
import {
  CheckSquare,
  ArrowRight,
} from "lucide-react";
import SimplePagination from "@/components/shared/simple-pagination";
import { ApprovalQueueHeader } from "@/components/requests/queue-page-header";
import EmptyState from "@/components/shared/empty-state";
import { hasRole } from "@/lib/auth/roles";
import { getMonthlyLeaveHistoryForRequests } from "@/lib/leave/monthly-history";
import MonthlyLeaveHistory from "@/components/leave/monthly-leave-history";

export const metadata = {
  title: "Duyệt đơn nghỉ phép | Tri Thức Việt",
};

export default async function ApprovalsLeavePage(
  props: {
    searchParams?: Promise<{ page?: string; employeeId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();

  if (!canApproveWorkflowRequests(user)) {
    redirect(canSubmitPersonalRequests(user) ? "/leave" : "/");
  }

  const pageSize = 25;
  const pageNumber = Math.max(
    1,
    Math.min(100000, Number(searchParams?.page) || 1),
  );
  const employeeId = isUuid(searchParams?.employeeId)
    ? searchParams.employeeId
    : undefined;
  const canOpenEmployee = canViewRequestScope(user);
  const [fetchedRequests, summary, queueAll] = await Promise.all([
    getPendingLeaveRequestsForApprover(
      user,
      { limit: pageSize, offset: (pageNumber - 1) * pageSize },
      employeeId,
    ),
    getPendingLeaveApprovalSummary(user),
    getPendingLeaveRequestsForApprover(user),
  ]);
  const hasNextPage = fetchedRequests.length > pageSize;
  const pendingRequests = fetchedRequests.slice(0, pageSize);
  const monthlyHistory = await getMonthlyLeaveHistoryForRequests(
    pendingRequests.filter((req) => req.requires_director_approval),
  );
  const needsActionCount = summary.total;
  const firstLevelCount = summary.firstLevel;
  const finalLevelCount = summary.finalLevel;

  return (
    <div className="space-y-6">
      <ApprovalQueueHeader
        title="Hàng đợi duyệt đơn nghỉ phép"
        badge={<>{needsActionCount} đơn cần xử lý</>}
        description={
          hasRole(user, "ADMIN")
            ? "Bạn có thể duyệt hoặc từ chối mọi đơn đang chờ, trừ đơn của chính mình."
            : "Các đơn chưa được xử lý sẽ được ưu tiên hiển thị tại đây. Bạn chỉ nhìn thấy những đơn đang đến đúng bước duyệt của mình."
        }
        switchLink={{
          href: "/approvals/out-office",
          label: "Chuyển sang duyệt Ra ngoài →",
        }}
      />

      {needsActionCount > 0 && (
        <div
          className="grid grid-cols-1 sm:grid-cols-3 gap-3"
          aria-live="polite"
        >
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wide text-amber-800">
              Cần xử lý ngay
            </p>
            <p className="mt-1 text-2xl font-black text-amber-950">
              {needsActionCount}
            </p>
            <p className="text-xs font-medium text-amber-800">
              đơn đang chờ bạn xem
            </p>
          </div>
          <div className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wide text-blue-800">
              {hasRole(user, "ADMIN")
                ? "Chờ xử lý trực tiếp"
                : hasRole(user, "DIRECTOR")
                  ? "Chờ duyệt trực tiếp"
                  : "Chờ duyệt cấp 1"}
            </p>
            <p className="mt-1 text-2xl font-black text-blue-950">
              {firstLevelCount}
            </p>
            <p className="text-xs font-medium text-blue-800">
              {hasRole(user, "ADMIN")
                ? "đơn đang chờ có thể được Admin xử lý trực tiếp"
                : hasRole(user, "DIRECTOR")
                  ? "đơn PENDING có thể được Giám đốc duyệt trực tiếp"
                  : "đơn chưa được Trưởng phòng duyệt"}
            </p>
          </div>
          <div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3">
            <p className="text-xs font-bold uppercase tracking-wide text-violet-800">
              {hasRole(user, "ADMIN") ? "Chờ Admin xử lý" : "Chờ duyệt cấp 2"}
            </p>
            <p className="mt-1 text-2xl font-black text-violet-950">
              {finalLevelCount}
            </p>
            <p className="text-xs font-medium text-violet-800">
              {hasRole(user, "ADMIN")
                ? "đơn đã qua cấp 1, Admin có thể duyệt trực tiếp"
                : "đơn đang chờ Giám đốc duyệt"}
            </p>
          </div>
        </div>
      )}

      {queueAll.length > 0 && (
        <QueueEmployeeFilter
          action="/approvals/leave"
          employeeId={employeeId}
          users={uniqueEmployees(queueAll)}
        />
      )}

      {pendingRequests.length === 0 ? (
        <EmptyState
          tone="brand"
          icon={CheckSquare}
          title="Không có đơn chưa duyệt"
          description="Tuyệt vời! Bạn đã hoàn tất tất cả các yêu cầu phê duyệt đơn nghỉ phép thuộc thẩm quyền của mình."
        />
      ) : (
        <div className="space-y-4">
          {pendingRequests.map((req) => (
            <div
              key={req.id}
              className={`bg-white rounded-2xl border shadow-xs p-6 hover:shadow-md transition-all space-y-4 ${
                req.status === "PENDING"
                  ? "border-amber-300 ring-1 ring-amber-100"
                  : "border-violet-300 ring-1 ring-violet-100"
              }`}
            >
              <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-slate-100 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-emerald-100 text-brand border border-emerald-200 flex items-center justify-center font-bold text-sm shrink-0">
                    {req.employee_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      <EmployeeRequestsLink
                        kind="leave"
                        employeeId={req.employee_id}
                        name={req.employee_name}
                        enabled={canOpenEmployee}
                      />
                    </h3>
                    <p className="text-xs text-slate-500 font-medium">
                      {req.employee_role} •{" "}
                      {req.department_name || "Chưa phân bổ"}{" "}
                      {req.team_name ? `• ${req.team_name}` : ""}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wide ${
                      req.status === "PENDING"
                        ? "bg-amber-100 text-amber-900"
                        : "bg-violet-100 text-violet-900"
                    }`}
                  >
                    {req.status === "PENDING"
                      ? hasRole(user, "ADMIN")
                        ? "Admin duyệt trực tiếp"
                        : hasRole(user, "DIRECTOR")
                          ? "Chờ Giám đốc duyệt trực tiếp"
                          : "Chưa duyệt cấp 1"
                      : hasRole(user, "ADMIN")
                        ? "Admin duyệt trực tiếp"
                        : "Chưa duyệt cấp 2"}
                  </span>
                  {req.is_revision && (
                    <span
                      className="inline-flex items-center whitespace-nowrap rounded-full border border-sky-200 bg-sky-50 px-2.5 py-1 text-xs font-bold text-sky-800"
                      title="Đơn đã duyệt trước đó, người nộp vừa cập nhật"
                    >
                      Đơn cập nhật
                    </span>
                  )}
                  <StatusBadge {...leaveStatusDisplay(req.status)} />
                  <Link
                    href={`/leave/${req.id}`}
                    className="inline-flex items-center whitespace-nowrap px-3 py-1.5 rounded-lg text-xs font-bold text-brand bg-emerald-50 hover:bg-brand hover:text-white transition-all"
                    title="Xem chi tiết"
                  >
                    Xem đơn
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </div>
              </div>

              {/* Thông tin thời gian và lý do */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs sm:text-sm bg-slate-50/80 p-4 rounded-xl border border-slate-200/70">
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Thời gian nghỉ:
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatIsoDateRangeVN(req.start_date, req.end_date)}
                  </span>
                  <span className="mt-1 block text-slate-600">
                    {formatLeavePeriod(
                      req.start_date,
                      req.end_date,
                      req.start_day_part,
                      req.end_day_part,
                    )}
                  </span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Số ngày làm việc:
                  </span>
                  <span className="font-bold text-brand text-base">
                    {req.duration_days} ngày
                  </span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Cấp duyệt hiện tại:
                  </span>
                  <span className="font-semibold text-slate-800">
                    {req.status === "PENDING"
                      ? hasRole(user, "ADMIN")
                        ? "Quản trị hệ thống duyệt trực tiếp"
                        : hasRole(user, "DIRECTOR")
                          ? "Giám đốc duyệt trực tiếp"
                          : "Duyệt Cấp 1 (Trưởng phòng)"
                      : hasRole(user, "ADMIN")
                        ? "Quản trị hệ thống duyệt trực tiếp"
                        : "Duyệt Cấp 2 (Giám đốc)"}
                  </span>
                </div>
              </div>

              {req.requires_director_approval && (
                <MonthlyLeaveHistory summaries={monthlyHistory.get(req.id)} />
              )}

              <div className="text-xs sm:text-sm text-slate-700 font-medium">
                <span className="font-bold text-slate-900">Lý do nghỉ: </span>
                {req.reason || "—"}
              </div>

              {/* Khu vực thao tác Duyệt / Từ chối */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span className="text-xs text-slate-400">
                  Gửi lúc {formatDateTimeVN(req.created_at)}
                </span>
                <ApprovalActions requestId={req.id} />
              </div>
            </div>
          ))}
        </div>
      )}
      <SimplePagination
        page={pageNumber}
        hasNext={hasNextPage}
        hrefFor={(p) => `/approvals/leave?${new URLSearchParams({ page: String(p), ...(employeeId ? { employeeId } : {}) }).toString()}`}
        summary={<>Trang {pageNumber} · {needsActionCount} đơn thuộc hàng đợi</>}
      />
    </div>
  );
}
