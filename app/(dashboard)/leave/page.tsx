import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import { requireAuth } from "@/lib/auth/permissions";
import {
  countScopedLeaveRequests,
  countVisibleLeaveRequests,
  getVisibleLeaveRequests,
  getScopedLeaveRequests,
  ScopedLeaveFilter,
  type LeaveRequestDetail,
} from "@/lib/leave/queries";
import { evaluateLeaveApproval } from "@/lib/leave/workflow";
import type { SafeUser } from "@/lib/types/user";
import QuickApproveButton from "@/components/requests/quick-approve-button";
import QuickRejectButton from "@/components/requests/quick-reject-button";
import {
  canSubmitPersonalRequests,
  canApproveWorkflowRequests,
  canViewRequestScope,
} from "@/lib/auth/roles";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import {
  getFilterOptionsInScope,
  getUsersInScope,
} from "@/lib/db/queries/users";
import { redirect } from "next/navigation";
import { buttonClassName } from "@/components/ui/button";
import MobileCollapse from "@/components/shared/mobile-collapse";
import EmptyState from "@/components/shared/empty-state";
import StatusBadge from "@/components/shared/status-badge";
import { leaveStatusDisplay } from "@/lib/requests/status-display";
import PushReminder from "@/components/notifications/push-reminder";
import ExportForm from "@/components/requests/export-form";
import ScopeFilterForm from "@/components/requests/scope-filter-form";
import { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";
import {
  isDashboardLeaveStatus,
  leaveReportStatusOptions,
} from "@/lib/dashboard/report-filter-options";
import LeaveDocumentDialog from "@/components/leave/leave-document-dialog";
import ClickableRequestRow from "@/components/requests/clickable-request-row";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import Link from "next/link";
import {
  Plus,
  FileText,
  ArrowRight,
  Calendar,
} from "lucide-react";
import PaginationControls from "@/components/shared/pagination-controls";
import { pageOf, parsePageRequest, type PageParams } from "@/lib/pagination";
import { formatIsoDateRangeVN } from "@/lib/date-time";
import { hasRole } from "@/lib/auth/roles";

export const metadata = {
  title: "Đơn nghỉ phép | Tri Thức Việt",
};

export default async function LeaveListPage(
  props: {
    searchParams: Promise<PageParams & {
      status?: string;
      tab?: string;
      employeeId?: string;
      departmentId?: string;
      teamId?: string;
      from?: string;
      to?: string;
      view?: string;
      dayDate?: string;
      weekDate?: string;
      month?: string;
      year?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  const canSubmit = canSubmitPersonalRequests(user);
  const canTrackScope = canViewRequestScope(user);
  if (!canSubmit && !canTrackScope) {
    redirect(canApproveWorkflowRequests(user) ? "/approvals/leave" : "/");
  }

  const currentFilter = isDashboardLeaveStatus(searchParams?.status)
    ? searchParams.status
    : "ALL";
  const dateFilter = getDashboardDateFilterSelection({
    ...searchParams,
    view:
      searchParams?.view ||
      (searchParams?.from || searchParams?.to ? "range" : undefined),
  });
  const pageRequest = parsePageRequest(searchParams);
  const scopeLabel = getUserDataScopeLabel(user);
  const hasScope = canTrackScope;
  const activeTab = hasScope
    ? canSubmit && searchParams?.tab === "mine"
      ? "mine"
      : "scope"
    : "mine";

  const filters = leaveReportStatusOptions;

  let requests: LeaveRequestDetail[];
  let pagination: ReturnType<typeof pageOf>;
  let scopedUsers: Awaited<ReturnType<typeof getUsersInScope>> = [];
  let filterOptions: Awaited<ReturnType<typeof getFilterOptionsInScope>> = {
    departments: [],
    teams: [],
  };

  if (activeTab === "scope" && hasScope) {
    const filter: ScopedLeaveFilter = {
      status: currentFilter,
      employeeId: searchParams?.employeeId || undefined,
      departmentId: searchParams?.departmentId || undefined,
      teamId: searchParams?.teamId || undefined,
      fromDate: dateFilter.fromDate || undefined,
      toDate: dateFilter.toDate || undefined,
    };
    let total: number;
    [total, scopedUsers, filterOptions] = await Promise.all([
      countScopedLeaveRequests(user, filter),
      getUsersInScope(user, searchParams?.departmentId, searchParams?.teamId),
      getFilterOptionsInScope(user, searchParams?.departmentId),
    ]);
    pagination = pageOf(pageRequest, total);
    requests = await getScopedLeaveRequests(user, filter, pagination.rowLimit);
  } else {
    pagination = pageOf(pageRequest, await countVisibleLeaveRequests(user, currentFilter));
    requests = await getVisibleLeaveRequests(user, currentFilter, pagination.rowLimit);
  }

  // Hiện nút "Duyệt" khi người xem được duyệt đơn này theo đúng quy tắc của
  // trang chi tiết; server vẫn kiểm tra lại khi bấm duyệt.
  const canQuickApprove = (r: LeaveRequestDetail) =>
    activeTab === "scope" &&
    canApproveWorkflowRequests(user) &&
    (r.status === "PENDING" || r.status === "APPROVED_BY_LEAD") &&
    evaluateLeaveApproval(
      user,
      {
        id: r.employee_id,
        role: r.applicant_role,
        roles: r.applicant_roles,
        manager_id: r.applicant_manager_id,
      } as SafeUser,
      r.status,
      r.requires_director_approval,
    ).allowed;

  const buildTabUrl = (tab: string) => {
    const params = new URLSearchParams();
    if (hasScope) params.set("tab", tab);
    if (currentFilter !== "ALL") params.set("status", currentFilter);
    const qs = params.toString();
    return qs ? `/leave?${qs}` : "/leave";
  };

  /** Bộ lọc đang chọn dưới dạng tham số URL, dùng cho nút trạng thái và phân trang. */
  const filterParams = (status: string): Record<string, string | undefined> => ({
    tab: hasScope ? activeTab : undefined,
    status: status === "ALL" ? undefined : status,
    employeeId: searchParams.employeeId,
    departmentId: searchParams.departmentId,
    teamId: searchParams.teamId,
    view: dateFilter.view,
    dayDate: dateFilter.view === "day" ? dateFilter.dayDate : undefined,
    weekDate: dateFilter.view === "week" ? dateFilter.weekDate : undefined,
    month: dateFilter.view === "month" ? dateFilter.month : undefined,
    year: dateFilter.view === "year" ? dateFilter.year : undefined,
    from: dateFilter.view === "range" ? dateFilter.fromDate : undefined,
    to: dateFilter.view === "range" ? dateFilter.toDate : undefined,
  });
  const buildFilterUrl = (status: string) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries({ ...filterParams(status), pageSize: searchParams.pageSize }))
      if (value) params.set(key, value);
    return `/leave?${params.toString()}`;
  };
  const exportParams = new URLSearchParams({ type: "leave" });
  if (currentFilter !== "ALL") exportParams.set("status", currentFilter);
  if (activeTab === "scope")
    for (const key of [
      "employeeId",
      "departmentId",
      "teamId",
    ] as const)
      if (searchParams?.[key]) exportParams.set(key, searchParams[key]!);

  // Số ô đang lọc (không tính trạng thái, đã có hàng nút riêng bên dưới).
  const activeFilterCount = [
    searchParams?.departmentId,
    searchParams?.teamId,
    searchParams?.employeeId,
    dateFilter.view !== "all",
  ].filter(Boolean).length;
  // Bảng của phòng ban/công ty có nhiều cột và nút duyệt: dưới 1360px dùng thẻ (máy tính bảng hai cột)
  // để không cột nào bị cột Thao tác che.
  const cardListClass = activeTab === "scope" ? "md:grid-cols-2 min-[1360px]:hidden" : "md:hidden";
  const tableClass = activeTab === "scope" ? "min-[1360px]:block" : "md:block";

  return (
    <div className="space-y-4 sm:space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-2xl p-4 sm:p-6 shadow-xs border border-slate-200/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <a href="#all-requests" className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Quản lý Đơn nghỉ phép
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-brand border border-emerald-200">
              {pagination.controls.total.toLocaleString("vi-VN")} đơn
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {activeTab === "scope"
              ? `Đơn nghỉ phép trong phạm vi: ${scopeLabel}`
              : "Theo dõi tiến trình và trạng thái các đơn nghỉ phép cá nhân của bạn."}
          </p>
        </a>

        {canSubmit && activeTab === "mine" && (
          <Link
            href="/leave/new"
            className="inline-flex min-h-11 items-center justify-center gap-2 px-4 py-2.5 mouse:min-h-0 rounded-xl shadow-xs text-xs sm:text-sm font-bold text-white bg-brand hover:bg-brand-dark transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo đơn nghỉ phép</span>
          </Link>
        )}
      </div>

      {activeTab === "mine" && requests.length > 0 && (
        <PushReminder reason="Bật thông báo để biết ngay khi đơn được duyệt" />
      )}

      {/* Tabs Switcher: Đơn của tôi / Toàn bộ đơn */}
      {hasScope && (
        <div className="flex items-center gap-2 bg-slate-200/60 p-1.5 rounded-xl w-fit">
          {canSubmit && (
            <Link
              href={buildTabUrl("mine")}
              className={`inline-flex min-h-11 items-center px-4 py-2 text-xs mouse:min-h-0 sm:text-sm font-bold rounded-lg transition-all ${
                activeTab === "mine"
                  ? "bg-white text-brand shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Đơn của tôi
            </Link>
          )}
          <Link
            href={buildTabUrl("scope")}
            className={`inline-flex min-h-11 items-center px-4 py-2 text-xs mouse:min-h-0 sm:text-sm font-bold rounded-lg transition-all ${
              activeTab === "scope"
                ? "bg-white text-brand shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            {hasRole(user, "MANAGER")
              ? "Đơn phòng ban"
              : hasRole(user, "TEAM_LEAD")
                ? "Đơn trong team"
                : "Toàn bộ đơn công ty"}
          </Link>
        </div>
      )}

      {/* Scope Filter Bar */}
      {activeTab === "scope" && (
        <MobileCollapse
          label={activeFilterCount > 0 ? `Bộ lọc danh sách (${activeFilterCount} đang áp dụng)` : "Bộ lọc danh sách"}
        >
        <ScopeFilterForm
          basePath="/leave"
          status={currentFilter}
          departmentId={searchParams?.departmentId}
          teamId={searchParams?.teamId}
          employeeId={searchParams?.employeeId}
          pageSize={searchParams.pageSize}
          dateFilter={dateFilter}
          departments={filterOptions.departments}
          teams={filterOptions.teams}
          users={scopedUsers}
        />
        </MobileCollapse>
      )}

      {/* Chưa lọc ngày thì mặc định xuất cả năm nay. */}
      <MobileCollapse label="Xuất danh sách ra Excel / CSV">
      <ExportForm
        params={Object.fromEntries(exportParams)}
        fromDate={dateFilter.fromDate || `${dateFilter.year}-01-01`}
        toDate={dateFilter.toDate || `${dateFilter.year}-12-31`}
      />
      </MobileCollapse>

      {/* Filter Status Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {filters.map((f) => {
          const isActive = currentFilter === f.value;
          return (
            <Link
              key={f.value}
              href={buildFilterUrl(f.value)}
              className={`inline-flex min-h-11 items-center px-3.5 py-1.5 text-xs mouse:min-h-0 font-bold rounded-xl whitespace-nowrap transition-all ${
                isActive
                  ? "bg-brand text-white shadow-xs"
                  : "bg-white text-slate-600 hover:bg-slate-100 border border-slate-200/80"
              }`}
            >
              {f.label}
            </Link>
          );
        })}
      </div>

      {/* Main Request Table Card */}
      <div id="all-requests" className="scroll-mt-20">
      {/* Màn hình hẹp: danh sách thẻ thay cho bảng */}
      {requests.length > 0 && (
        <ul className={`grid grid-cols-1 gap-3 ${cardListClass}`}>
          {requests.map((r) => (
            <li
              key={r.id}
              className="flex min-w-0 flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  {activeTab === "scope" && (
                    <div>
                      <p className="font-bold text-slate-900"><EmployeeRequestsLink kind="leave" employeeId={r.employee_id} name={r.employee_name} enabled /></p>
                      <p className="text-xs font-medium text-slate-500">
                        {r.department_name || "—"}
                      </p>
                    </div>
                  )}
                  <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-slate-900">
                    <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                      <Calendar className="w-3.5 h-3.5 shrink-0 text-brand" />
                      {formatIsoDateRangeVN(r.start_date, r.end_date)}
                    </span>
                    <span className="whitespace-nowrap font-medium text-slate-500">
                      · {r.duration_days} ngày
                    </span>
                  </p>
                  <p className="text-xs font-medium text-slate-500">
                    {formatLeavePeriod(
                      r.start_date,
                      r.end_date,
                      r.start_day_part,
                      r.end_day_part,
                    )}
                  </p>
                </div>
                <StatusBadge {...leaveStatusDisplay(r.status)} />
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                {r.reason || "—"}
              </p>
              <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-3">
                {r.status === "WAITING_FOR_DOC" && r.employee_id === user.id && (
                  <LeaveDocumentDialog requestId={r.id} />
                )}
                {canQuickApprove(r) && (
                <>
                  <QuickApproveButton
                    requestType="LEAVE"
                    requestId={r.id}
                    employeeName={r.employee_name}
                  />
                  <QuickRejectButton
                    requestType="LEAVE"
                    requestId={r.id}
                    employeeName={r.employee_name}
                  />
                </>
                )}
                <Link
                  href={`/leave/${r.id}`}
                  className="inline-flex min-h-11 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-4 text-sm font-bold text-brand transition-colors hover:border-emerald-300 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                >
                  Chi tiết
                  <ArrowRight className="w-4 h-4 ml-1" />
                </Link>
              </div>
            </li>
          ))}
        </ul>
      )}
      {requests.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="Không có đơn nghỉ phép nào"
          description={
            activeTab === "scope"
              ? "Không có đơn nào phù hợp với bộ lọc hiện tại trong phạm vi của bạn."
              : currentFilter === "ALL"
                ? "Bạn chưa tạo đơn nghỉ phép nào trong hệ thống."
                : "Không có đơn nào phù hợp với bộ lọc hiện tại."
          }
          action={
            activeTab === "mine" && canSubmit && currentFilter === "ALL" && (
              <Link href="/leave/new" className={buttonClassName({ size: "sm", className: "px-4" })}>
                <Plus className="h-4 w-4" aria-hidden />
                Tạo đơn đầu tiên
              </Link>
            )
          }
        />
      ) : (
        <div className={`hidden ${tableClass} bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
              <thead className="bg-slate-50/90 text-slate-700 font-bold uppercase text-[11px] tracking-wider">
                <tr>
                  {activeTab === "scope" && (
                    <th className="px-3 py-3.5">Nhân viên</th>
                  )}
                  <th className="px-3 py-3.5">Thời gian nghỉ</th>
                  <th className="px-3 py-3.5">Số ngày</th>
                  <th className="px-3 py-3.5">Lý do</th>
                  <th className="px-3 py-3.5">Trạng thái</th>
                  <th className="px-3 py-3.5 text-right sticky right-0 z-10 bg-slate-50 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)]">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {requests.map((r) => (
                  <ClickableRequestRow
                    key={r.id}
                    href={`/leave/${r.id}`}
                    label={`Mở chi tiết đơn nghỉ phép của ${r.employee_name || user.full_name}`}
                    className="group hover:bg-slate-50/80 transition-colors"
                  >
                    {activeTab === "scope" && (
                      <td className="px-3 py-4 font-bold text-slate-900 whitespace-nowrap">
                        <EmployeeRequestsLink
                          kind="leave"
                          employeeId={r.employee_id}
                          name={r.employee_name}
                          enabled
                        />
                        <p className="mt-1 text-xs font-medium text-slate-500">
                          {r.department_name || "—"}
                        </p>
                      </td>
                    )}
                    <td className="px-3 py-4 font-medium text-slate-900 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-brand" />
                        <span className="font-semibold">{formatIsoDateRangeVN(r.start_date, r.end_date)}</span>
                      </div>
                      <p className="mt-1 text-xs font-medium text-slate-500">
                        {formatLeavePeriod(
                          r.start_date,
                          r.end_date,
                          r.start_day_part,
                          r.end_day_part,
                        )}
                      </p>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <span className="font-bold text-slate-900 text-sm">
                        {r.duration_days}
                      </span>{" "}
                      ngày
                    </td>
                    <td
                      className="px-3 py-4 text-slate-600 font-medium"
                      title={r.reason || ""}
                    >
                      <div className="min-w-[10rem] max-w-[15rem] whitespace-normal break-words line-clamp-2">{r.reason || "—"}</div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <StatusBadge {...leaveStatusDisplay(r.status)} />
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap sticky right-0 z-10 bg-white shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] group-hover:bg-slate-50">
                      <div className="flex items-center justify-end gap-2">
                        {r.status === "WAITING_FOR_DOC" &&
                          r.employee_id === user.id && (
                            <LeaveDocumentDialog requestId={r.id} />
                          )}
                        {canQuickApprove(r) && (
                        <>
                          <QuickApproveButton
                            requestType="LEAVE"
                            requestId={r.id}
                            employeeName={r.employee_name}
                          />
                          <QuickRejectButton
                            requestType="LEAVE"
                            requestId={r.id}
                            employeeName={r.employee_name}
                          />
                        </>
                        )}
                        <Link
                          href={`/leave/${r.id}`}
                          className="inline-flex min-h-11 mouse:min-h-0 items-center rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-brand transition-colors hover:border-emerald-300 hover:bg-emerald-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
                        >
                          Chi tiết
                          <ArrowRight className="w-3.5 h-3.5 ml-1" />
                        </Link>
                      </div>
                    </td>
                  </ClickableRequestRow>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
      </div>
      {requests.length > 0 && (
        <PaginationControls
          standalone
          basePath="/leave"
          params={filterParams(currentFilter)}
          hash="all-requests"
          {...pagination.controls}
        />
      )}
    </div>
  );
}
