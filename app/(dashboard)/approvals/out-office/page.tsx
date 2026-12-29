import { isUuid } from "@/lib/validation/uuid";
import QueueEmployeeFilter from "@/components/requests/queue-employee-filter";
import EmployeeRequestsLink, {
  uniqueEmployees,
} from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import { requireAuth } from "@/lib/auth/permissions";
import {
  canApproveOutOfficeRequests,
  canSubmitPersonalRequests,
} from "@/lib/auth/roles";
import { redirect } from "next/navigation";
import {
  getPendingOutOfficeRequestsForApprover,
  getPendingOutOfficeApprovalSummary,
} from "@/lib/out-office/queries";
import StatusBadge from "@/components/shared/status-badge";
import { outOfficeStatusDisplay } from "@/lib/requests/status-display";
import OutOfficeApprovalActions from "@/components/out-office/approval-actions";
import Link from "next/link";
import { Clock, ArrowRight, Briefcase, UserCheck } from "lucide-react";
import SimplePagination from "@/components/shared/simple-pagination";
import { ApprovalQueueHeader } from "@/components/requests/queue-page-header";
import QueueTabs from "@/components/requests/queue-tabs";
import EmptyState from "@/components/shared/empty-state";
import { formatIsoDateVN } from "@/lib/date-time";
import { hasRole } from "@/lib/auth/roles";

export const metadata = {
  title: "Duyệt đơn ra ngoài | Tri Thức Việt",
};

export default async function ApprovalsOutOfficePage(
  props: {
    searchParams?: Promise<{ page?: string; employeeId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();

  if (!canApproveOutOfficeRequests(user)) {
    redirect(canSubmitPersonalRequests(user) ? "/out-office" : "/");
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
    getPendingOutOfficeRequestsForApprover(
      user,
      { limit: pageSize, offset: (pageNumber - 1) * pageSize },
      employeeId,
    ),
    getPendingOutOfficeApprovalSummary(user),
    getPendingOutOfficeRequestsForApprover(user),
  ]);
  const hasNextPage = fetchedRequests.length > pageSize;
  const pendingRequests = fetchedRequests.slice(0, pageSize);
  const needsActionCount = summary.total;

  return (
    <div className="space-y-3 sm:space-y-6">
      <QueueTabs user={user} current="out-office" />
      <ApprovalQueueHeader
        title="Duyệt đơn ra ngoài"
        badge={<>{needsActionCount} đơn chưa duyệt</>}
        description={
          hasRole(user, "ADMIN")
            ? "Bạn có thể duyệt hoặc từ chối mọi đơn đang chờ, trừ đơn của chính mình."
            : hasRole(user, "DIRECTOR")
              ? "Bạn có thể duyệt hoặc từ chối mọi đơn đang chờ của nhân viên, kể cả đơn đã được gán cho quản lý trực tiếp."
              : "Chỉ các đơn chờ quản lý trực tiếp duyệt mới xuất hiện tại đây. Sau khi duyệt, Bảo vệ ghi nhận giờ ra; khi nhân viên quay lại, Kế toán xác nhận hoàn tất."
        }
      />

      {queueAll.length > 0 && (
        <QueueEmployeeFilter
          action="/approvals/out-office"
          employeeId={employeeId}
          users={uniqueEmployees(queueAll)}
        />
      )}

      {pendingRequests.length === 0 ? (
        <EmptyState
          tone="brand"
          icon={Clock}
          title="Không có đơn chưa duyệt"
          description="Hiện tại không có đơn xin ra ngoài nào đang chờ bạn duyệt."
        />
      ) : (
        <div className="space-y-4">
          {pendingRequests.map((req) => (
            <div
              key={req.id}
              className="bg-white rounded-2xl border border-amber-300 ring-1 ring-amber-100 shadow-xs p-4 sm:p-6 hover:shadow-md transition-all space-y-3 sm:space-y-4"
            >
              <div className="flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3 border-b border-slate-100 pb-3 sm:pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 border border-blue-200 flex items-center justify-center font-bold text-sm shrink-0">
                    {req.employee_name.slice(0, 2).toUpperCase()}
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      <EmployeeRequestsLink
                        kind="out-office"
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
                    className="whitespace-nowrap px-2.5 py-1 rounded-lg text-[11px] font-black uppercase tracking-wide bg-amber-100 text-amber-900"
                  >
                    Chưa duyệt
                  </span>
                  <span className="text-xs font-bold text-slate-600">{req.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : "Ra ngoài"}</span>
                  <span className="hidden sm:inline-flex">
                    <StatusBadge {...outOfficeStatusDisplay(req.status, req.request_kind)} />
                  </span>
                  <Link
                    href={`/out-office/${req.id}`}
                    className="inline-flex min-h-11 items-center whitespace-nowrap px-3 py-1.5 rounded-lg text-xs mouse:min-h-0 font-bold text-brand bg-emerald-50 hover:bg-brand hover:text-white transition-all"
                    title="Xem chi tiết"
                  >
                    Xem đơn
                    <ArrowRight className="w-3.5 h-3.5 ml-1" />
                  </Link>
                </div>
              </div>

              {/* Thông tin thời gian và lý do */}
              <div className={`grid grid-cols-2 ${req.request_kind === "OUTING" ? "sm:grid-cols-3" : "sm:grid-cols-2"} gap-3 text-xs sm:text-sm bg-slate-50/80 p-3 sm:p-4 rounded-xl border border-slate-200/70`}>
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Ngày ra ngoài:
                  </span>
                  <span className="font-bold text-slate-900">
                    {formatIsoDateVN(req.request_date)}
                  </span>
                </div>
                <div>
                  <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-0.5">
                    Khung giờ:
                  </span>
                  <span className="font-bold text-slate-900">
                    {req.start_time} → {req.end_time} ({req.estimated_hours}h)
                  </span>
                </div>
                {req.request_kind === "OUTING" && (
                  <div>
                    <span className="text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-0.5">
                      Mục đích:
                    </span>
                    <span>
                      {req.reason_type === "WORK" ? (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-md border border-blue-200">
                          <Briefcase className="w-3.5 h-3.5" /> Việc công
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-700 bg-slate-100 px-2 py-0.5 rounded-md border border-slate-200">
                          <UserCheck className="w-3.5 h-3.5" /> Việc riêng
                        </span>
                      )}
                    </span>
                  </div>
                )}
              </div>

              <div className="text-xs sm:text-sm text-slate-700 font-medium">
                <span className="font-bold text-slate-900">Lý do: </span>
                {req.reason || "—"}
              </div>

              {/* Thao tác duyệt hoặc từ chối */}
              <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <span className="hidden text-xs font-medium text-slate-500 sm:inline">
                  Duyệt đơn trước khi nhân viên ra ngoài
                </span>
                <OutOfficeApprovalActions
                  requestId={req.id}
                  currentStatus={req.status}
                />
              </div>
            </div>
          ))}
        </div>
      )}
      <SimplePagination
        page={pageNumber}
        hasNext={hasNextPage}
        hrefFor={(p) => `/approvals/out-office?${new URLSearchParams({ page: String(p), ...(employeeId ? { employeeId } : {}) }).toString()}`}
        summary={<>Trang {pageNumber} · {summary.total} đơn chờ duyệt</>}
      />
    </div>
  );
}
