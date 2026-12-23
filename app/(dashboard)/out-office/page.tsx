import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import { requireAuth } from "@/lib/auth/permissions";
import {
  getVisibleOutOfficeRequests,
  getScopedOutOfficeRequests,
  ScopedOutOfficeFilter,
} from "@/lib/out-office/queries";
import {
  canSubmitPersonalRequests,
  canApproveWorkflowRequests,
  canApproveOutOfficeRequests,
  canViewRequestScope,
} from "@/lib/auth/roles";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import {
  getFilterOptionsInScope,
  getUsersInScope,
} from "@/lib/db/queries/users";
import { redirect } from "next/navigation";
import OutOfficeStatusBadge from "@/components/out-office/out-office-status-badge";
import ClickableRequestRow from "@/components/requests/clickable-request-row";
import ScopeFilterForm from "@/components/requests/scope-filter-form";
import { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";
import {
  isDashboardOutOfficeStatus,
  outOfficeReportStatusOptions,
} from "@/lib/dashboard/report-filter-options";
import Link from "next/link";
import {
  Plus,
  Clock,
  ArrowRight,
  Calendar,
  Briefcase,
  Download,
} from "lucide-react";
import { formatIsoDateVN } from "@/lib/date-time";
import type { OutOfficeDetail } from "@/lib/out-office/queries";
import { evaluateOutOfficeApproval } from "@/lib/out-office/workflow";
import type { SafeUser } from "@/lib/types/user";
import { hasRole } from "@/lib/auth/roles";
import QuickApproveButton from "@/components/requests/quick-approve-button";
import QuickRejectButton from "@/components/requests/quick-reject-button";

export const metadata = {
  title: "Đơn ra ngoài | Tri Thức Việt",
};

export default async function OutOfficeListPage(
  props: {
    searchParams: Promise<{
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
      page?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  const canSubmit = canSubmitPersonalRequests(user);
  const canTrackScope = canViewRequestScope(user);
  if (!canSubmit && !canTrackScope) {
    redirect(
      canApproveWorkflowRequests(user) ? "/approvals/out-office" : "/",
    );
  }

  const currentFilter = isDashboardOutOfficeStatus(searchParams?.status)
    ? searchParams.status
    : "ALL";
  const dateFilter = getDashboardDateFilterSelection({
    ...searchParams,
    view:
      searchParams?.view ||
      (searchParams?.from || searchParams?.to ? "range" : undefined),
  });
  const pageSize = 25;
  const pageNumber = Math.max(
    1,
    Math.min(100000, Number(searchParams?.page) || 1),
  );
  const pagination = { limit: pageSize, offset: (pageNumber - 1) * pageSize };
  const scopeLabel = getUserDataScopeLabel(user);
  const hasScope = canTrackScope;
  const activeTab = hasScope
    ? canSubmit && searchParams?.tab === "mine"
      ? "mine"
      : "scope"
    : "mine";

  const filters = outOfficeReportStatusOptions;

  let requests;
  let scopedUsers: Awaited<ReturnType<typeof getUsersInScope>> = [];
  let filterOptions: Awaited<ReturnType<typeof getFilterOptionsInScope>> = {
    departments: [],
    teams: [],
  };

  if (activeTab === "scope" && hasScope) {
    const filter: ScopedOutOfficeFilter = {
      status: currentFilter,
      employeeId: searchParams?.employeeId || undefined,
      departmentId: searchParams?.departmentId || undefined,
      teamId: searchParams?.teamId || undefined,
      fromDate: dateFilter.fromDate || undefined,
      toDate: dateFilter.toDate || undefined,
    };
    [requests, scopedUsers, filterOptions] = await Promise.all([
      getScopedOutOfficeRequests(user, filter, pagination),
      getUsersInScope(user, searchParams?.departmentId, searchParams?.teamId),
      getFilterOptionsInScope(
        user,
        searchParams?.departmentId,
        searchParams?.teamId,
      ),
    ]);
  } else {
    requests = await getVisibleOutOfficeRequests(
      user,
      currentFilter,
      pagination,
    );
  }

  const hasNextPage = requests.length > pageSize;
  requests = requests.slice(0, pageSize);

  // Hiện nút "Duyệt" khi người xem được duyệt đơn này theo đúng quy tắc của
  // trang chi tiết; server vẫn kiểm tra lại khi bấm duyệt.
  const canQuickApprove = (r: OutOfficeDetail) =>
    activeTab === "scope" &&
    canApproveOutOfficeRequests(user) &&
    r.status === "PENDING" &&
    Boolean(r.applicant_role) &&
    evaluateOutOfficeApproval(
      user,
      {
        id: r.employee_id,
        role: r.applicant_role,
        roles: [r.applicant_role],
        manager_id: r.applicant_manager_id ?? null,
        team_id: r.applicant_team_id ?? null,
      } as SafeUser,
      r.status,
    ).allowed;

  const buildTabUrl = (tab: string) => {
    const params = new URLSearchParams();
    if (hasScope) params.set("tab", tab);
    if (currentFilter !== "ALL") params.set("status", currentFilter);
    const qs = params.toString();
    return qs ? `/out-office?${qs}` : "/out-office";
  };

  const buildFilterUrl = (status: string) => {
    const params = new URLSearchParams();
    if (hasScope) params.set("tab", activeTab);
    if (status !== "ALL") params.set("status", status);
    if (searchParams?.employeeId)
      params.set("employeeId", searchParams.employeeId);
    if (searchParams?.departmentId)
      params.set("departmentId", searchParams.departmentId);
    if (searchParams?.teamId) params.set("teamId", searchParams.teamId);
    params.set("view", dateFilter.view);
    if (dateFilter.view === "day") params.set("dayDate", dateFilter.dayDate);
    if (dateFilter.view === "week")
      params.set("weekDate", dateFilter.weekDate);
    if (dateFilter.view === "month") params.set("month", dateFilter.month);
    if (dateFilter.view === "year") params.set("year", dateFilter.year);
    if (dateFilter.view === "range") {
      if (dateFilter.fromDate) params.set("from", dateFilter.fromDate);
      if (dateFilter.toDate) params.set("to", dateFilter.toDate);
    }
    const qs = params.toString();
    return qs ? `/out-office?${qs}` : "/out-office";
  };
  const pageHref = (page: number) =>
    `${buildFilterUrl(currentFilter)}${buildFilterUrl(currentFilter).includes("?") ? "&" : "?"}page=${page}`;
  const exportParams = new URLSearchParams({ type: "out-office" });
  if (currentFilter !== "ALL") exportParams.set("status", currentFilter);
  if (activeTab === "scope")
    for (const key of [
      "employeeId",
      "departmentId",
      "teamId",
    ] as const)
      if (searchParams?.[key]) exportParams.set(key, searchParams[key]!);
  if (dateFilter.fromDate) exportParams.set("from", dateFilter.fromDate);
  if (dateFilter.toDate) exportParams.set("to", dateFilter.toDate);

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200/90 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <a href="#all-requests" className="block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-emerald-500">
          <div className="flex items-center gap-2">
            <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
              Quản lý Đơn xin ra ngoài
            </h1>
            <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
              {requests.length} đơn
            </span>
          </div>
          <p className="text-xs sm:text-sm text-slate-500 mt-1">
            {activeTab === "scope"
              ? `Đơn ra ngoài trong phạm vi: ${scopeLabel}`
              : "Theo dõi tiến trình và trạng thái các đơn ra ngoài do bạn tạo."}
          </p>
        </a>

        {canSubmit && activeTab === "mine" && (
          <Link
            href="/out-office/new"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl shadow-xs text-xs sm:text-sm font-bold text-white bg-[#005a3c] hover:bg-[#044e3f] transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Tạo đơn ra ngoài</span>
          </Link>
        )}
      </div>

      {/* Tabs Switcher: Đơn của tôi / Toàn bộ đơn */}
      {hasScope && (
        <div className="flex items-center gap-2 bg-slate-200/60 p-1.5 rounded-xl w-fit">
          {canSubmit && (
            <Link
              href={buildTabUrl("mine")}
              className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
                activeTab === "mine"
                  ? "bg-white text-[#005a3c] shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              Đơn của tôi
            </Link>
          )}
          <Link
            href={buildTabUrl("scope")}
            className={`px-4 py-2 text-xs sm:text-sm font-bold rounded-lg transition-all ${
              activeTab === "scope"
                ? "bg-white text-[#005a3c] shadow-xs"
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
        <ScopeFilterForm
          basePath="/out-office"
          status={currentFilter}
          departmentId={searchParams?.departmentId}
          teamId={searchParams?.teamId}
          employeeId={searchParams?.employeeId}
          dateFilter={dateFilter}
          departments={filterOptions.departments}
          teams={filterOptions.teams}
          users={scopedUsers}
        />
      )}

      <div className="flex justify-end gap-2">
        <Link
          href={`/api/reports/export?${exportParams.toString()}`}
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <Download className="h-4 w-4" />
          Xuất CSV
        </Link>
        <Link
          href={`/api/reports/export?${exportParams.toString()}&format=xlsx`}
          className="inline-flex items-center gap-2 rounded-lg border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-100"
        >
          <Download className="h-4 w-4" />
          Xuất Excel (.xlsx)
        </Link>
      </div>

      {/* Filter Status Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {filters.map((f) => {
          const isActive = currentFilter === f.value;
          return (
            <Link
              key={f.value}
              href={buildFilterUrl(f.value)}
              className={`px-3.5 py-1.5 text-xs font-bold rounded-xl whitespace-nowrap transition-all ${
                isActive
                  ? "bg-[#005a3c] text-white shadow-xs"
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
      {/* Điện thoại (< 768px): danh sách thẻ thay cho bảng */}
      {requests.length > 0 && (
        <ul className="space-y-3 md:hidden">
          {requests.map((r) => (
            <li
              key={r.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  {activeTab === "scope" && (
                    <div>
                      <p className="font-bold text-slate-900"><EmployeeRequestsLink kind="out-office" employeeId={r.employee_id} name={r.employee_name} enabled /></p>
                      <p className="text-xs font-medium text-slate-500">
                        {r.department_name || "—"}
                      </p>
                    </div>
                  )}
                  <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-slate-900">
                    <Calendar className="w-3.5 h-3.5 shrink-0 text-[#005a3c]" />
                    <span>{formatIsoDateVN(r.request_date)}</span>
                    <span className="text-slate-400">·</span>
                    <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                    <span className="font-medium text-slate-800">
                      {r.start_time} - {r.end_time}
                    </span>
                  </p>
                </div>
                <div className="flex max-w-[10rem] shrink-0 flex-col items-end gap-1">
                  <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                    {r.request_kind === "LATE_ARRIVAL" ? "Đi muộn" : r.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : "Ra ngoài"}
                  </span>
                  <OutOfficeStatusBadge status={r.status} requestKind={r.request_kind} wrap />
                </div>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                {r.request_kind === "OUTING" && (
                  <span className="font-semibold text-slate-700">
                    {r.reason_type === "WORK" ? "Việc công" : "Việc riêng"}:{" "}
                  </span>
                )}
                {r.reason || "—"}
              </p>
              <div className="mt-3 flex flex-wrap items-center justify-end gap-2">
                {canQuickApprove(r) && (
                <>
                  <QuickApproveButton
                    requestType="OUT_OFFICE"
                    requestId={r.id}
                    employeeName={r.employee_name}
                  />
                  <QuickRejectButton
                    requestType="OUT_OFFICE"
                    requestId={r.id}
                    employeeName={r.employee_name}
                  />
                </>
                )}
                <Link
                  href={`/out-office/${r.id}`}
                  className="inline-flex min-h-11 items-center rounded-lg bg-emerald-50 px-4 text-sm font-bold text-[#005a3c] transition-all hover:bg-[#005a3c] hover:text-white"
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
        <div className="bg-white p-12 text-center rounded-2xl border border-slate-200/90 shadow-xs space-y-3">
          <div className="w-12 h-12 rounded-xl bg-slate-100 text-slate-400 mx-auto flex items-center justify-center">
            <Clock className="w-6 h-6" />
          </div>
          <h3 className="text-sm font-bold text-slate-800">
            Không có đơn xin ra ngoài nào
          </h3>
          <p className="text-xs text-slate-500 max-w-sm mx-auto">
            {activeTab === "scope"
              ? "Không có đơn nào phù hợp với bộ lọc hiện tại trong phạm vi của bạn."
              : currentFilter === "ALL"
                ? "Bạn chưa tạo đơn ra ngoài nào trong hệ thống."
                : "Không có đơn nào phù hợp với bộ lọc hiện tại."}
          </p>
          {activeTab === "mine" && canSubmit && currentFilter === "ALL" && (
            <div className="pt-2">
              <Link
                href="/out-office/new"
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold rounded-xl text-white bg-[#005a3c] hover:bg-[#044e3f]"
              >
                <Plus className="w-4 h-4" />
                Tạo đơn đầu tiên
              </Link>
            </div>
          )}
        </div>
      ) : (
        <div className="hidden md:block bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden">
          <div className="overflow-x-auto">
            <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
              <thead className="bg-slate-50/90 text-slate-700 font-bold uppercase text-[11px] tracking-wider">
                <tr>
                  {activeTab === "scope" && (
                    <th className="px-3 py-3.5">Nhân viên</th>
                  )}
                  {activeTab === "scope" && (
                    <th className="px-3 py-3.5">Phòng ban</th>
                  )}
                  <th className="px-3 py-3.5">Ngày ra ngoài</th>
                  <th className="px-3 py-3.5">Khung giờ</th>
                  <th className="px-3 py-3.5">Loại / lý do</th>
                  <th className="px-3 py-3.5">Trạng thái</th>
                  <th className="px-3 py-3.5 text-right sticky right-0 z-10 bg-slate-50 shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)]">Thao tác</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 bg-white">
                {requests.map((r) => (
                  <ClickableRequestRow
                    key={r.id}
                    href={`/out-office/${r.id}`}
                    label={`Mở chi tiết đơn ra ngoài của ${r.employee_name || user.full_name}`}
                    className="group hover:bg-slate-50/80 transition-colors"
                  >
                    {activeTab === "scope" && (
                      <td className="px-3 py-4 font-bold text-slate-900 whitespace-nowrap">
                        <EmployeeRequestsLink
                          kind="out-office"
                          employeeId={r.employee_id}
                          name={r.employee_name}
                          enabled
                        />
                      </td>
                    )}
                    {activeTab === "scope" && (
                      <td className="px-3 py-4 text-slate-600 whitespace-nowrap font-medium">
                        {r.department_name || "—"}
                      </td>
                    )}
                    <td className="px-3 py-4 font-semibold text-slate-900 whitespace-nowrap">
                      <div className="flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-[#005a3c]" />
                        <span>{formatIsoDateVN(r.request_date)}</span>
                      </div>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap font-medium text-slate-800">
                      <div className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-slate-400" />
                        <span>
                          {r.start_time} - {r.end_time}
                        </span>
                      </div>
                    </td>
                    <td
                      className="px-3 py-4 text-slate-600 font-medium"
                      title={r.reason || ""}
                    >
                      <span className="flex min-w-[10rem] max-w-[15rem] items-start gap-1">
                        <Briefcase className="mt-1 w-3 h-3 text-slate-400 shrink-0" />
                        <span className="min-w-0 whitespace-normal break-words line-clamp-2">
                          <span className="font-semibold text-slate-700">
                            {r.request_kind === "LATE_ARRIVAL" ? "Đi muộn" : r.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : r.reason_type === "WORK"
                              ? "Việc công"
                              : "Việc riêng"}
                            :
                          </span>{" "}
                          {r.reason || "—"}
                        </span>
                      </span>
                    </td>
                    <td className="px-3 py-4 whitespace-nowrap">
                      <OutOfficeStatusBadge status={r.status} requestKind={r.request_kind} />
                    </td>
                    <td className="px-3 py-4 text-right whitespace-nowrap sticky right-0 z-10 bg-white shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] group-hover:bg-slate-50">
                      <div className="flex items-center justify-end gap-2">
                      {canQuickApprove(r) && (
                      <>
                        <QuickApproveButton
                          requestType="OUT_OFFICE"
                          requestId={r.id}
                          employeeName={r.employee_name}
                        />
                        <QuickRejectButton
                          requestType="OUT_OFFICE"
                          requestId={r.id}
                          employeeName={r.employee_name}
                        />
                      </>
                      )}
                      <Link
                        href={`/out-office/${r.id}`}
                        className="inline-flex items-center px-3 py-1 rounded-lg text-xs font-bold text-[#005a3c] bg-emerald-50 hover:bg-[#005a3c] hover:text-white transition-all"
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
      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <span className="text-slate-600">
          Trang {pageNumber} · tối đa {pageSize} đơn mỗi trang
        </span>
        <div className="flex gap-2">
          {pageNumber > 1 && (
            <Link
              href={pageHref(pageNumber - 1)}
              className="inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold text-slate-700 sm:h-8 sm:px-3 sm:text-xs"
            >
              Trước
            </Link>
          )}
          {hasNextPage && (
            <Link
              href={pageHref(pageNumber + 1)}
              className="inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold text-slate-700 sm:h-8 sm:px-3 sm:text-xs"
            >
              Tiếp
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
