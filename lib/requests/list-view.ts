import { canSubmitPersonalRequests, canViewRequestScope } from "@/lib/auth/roles";
import { getDashboardDateFilterSelection } from "@/lib/dashboard/date-filter";
import { parsePageRequest, type PageParams } from "@/lib/pagination";
import type { SafeUser } from "@/lib/types/user";

export type RequestListPath = "/leave" | "/out-office";

export type RequestListSearchParams = PageParams & {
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
};

/**
 * Trạng thái của trang danh sách đơn (nghỉ phép, ra ngoài) đọc từ URL và quyền người xem, kèm các
 * đường dẫn giữ nguyên bộ lọc. `status` là trạng thái đã kiểm tra hợp lệ ở trang gọi.
 */
export function getRequestListView<Status extends string>(
  user: SafeUser,
  searchParams: RequestListSearchParams,
  basePath: RequestListPath,
  status: Status,
) {
  const canSubmit = canSubmitPersonalRequests(user);
  const hasScope = canViewRequestScope(user);
  const activeTab: "mine" | "scope" =
    hasScope && !(canSubmit && searchParams.tab === "mine") ? "scope" : "mine";
  const { employeeId, departmentId, teamId, pageSize } = searchParams;
  const dateFilter = getDashboardDateFilterSelection({
    ...searchParams,
    view: searchParams.view || (searchParams.from || searchParams.to ? "range" : undefined),
  });
  const { view } = dateFilter;

  /** Bộ lọc đang chọn dưới dạng tham số URL, dùng cho nút trạng thái và phân trang. */
  const filterParams = (nextStatus: string): Record<string, string | undefined> => ({
    tab: hasScope ? activeTab : undefined,
    status: nextStatus === "ALL" ? undefined : nextStatus,
    employeeId,
    departmentId,
    teamId,
    view,
    dayDate: view === "day" ? dateFilter.dayDate : undefined,
    weekDate: view === "week" ? dateFilter.weekDate : undefined,
    month: view === "month" ? dateFilter.month : undefined,
    year: view === "year" ? dateFilter.year : undefined,
    from: view === "range" ? dateFilter.fromDate : undefined,
    to: view === "range" ? dateFilter.toDate : undefined,
  });

  return {
    basePath,
    status,
    canSubmit,
    hasScope,
    activeTab,
    dateFilter,
    employeeId,
    departmentId,
    teamId,
    pageSize,
    pageRequest: parsePageRequest(searchParams),
    /** Bộ lọc truyền cho truy vấn đơn theo phạm vi. */
    scopeFilter: {
      status,
      employeeId: employeeId || undefined,
      departmentId: departmentId || undefined,
      teamId: teamId || undefined,
      fromDate: dateFilter.fromDate || undefined,
      toDate: dateFilter.toDate || undefined,
    },
    /** Số ô đang lọc (không tính trạng thái, đã có hàng nút riêng). */
    activeFilterCount: [departmentId, teamId, employeeId, view !== "all"].filter(Boolean).length,
    pageParams: filterParams(status),
    tabHref(tab: "mine" | "scope") {
      return withQuery(basePath, {
        tab: hasScope ? tab : undefined,
        status: status === "ALL" ? undefined : status,
      });
    },
    statusHref(nextStatus: string) {
      return withQuery(basePath, { ...filterParams(nextStatus), pageSize });
    },
    /** Tham số cố định khi xuất Excel/CSV (khoảng ngày do người dùng chọn ở form xuất). */
    exportParams: definedParams({
      type: basePath === "/leave" ? "leave" : "out-office",
      status: status === "ALL" ? undefined : status,
      ...(activeTab === "scope" && { employeeId, departmentId, teamId }),
    }),
  };
}

export type RequestListView = ReturnType<typeof getRequestListView>;

function definedParams(params: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(
    Object.entries(params).filter((entry): entry is [string, string] => Boolean(entry[1])),
  );
}

function withQuery(basePath: string, params: Record<string, string | undefined>) {
  const query = new URLSearchParams(definedParams(params)).toString();
  return query ? `${basePath}?${query}` : basePath;
}
