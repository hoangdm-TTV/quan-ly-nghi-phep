import ApprovalMetricList from "@/components/dashboard/details/approval-metric-list";
import DetailsLayout from "@/components/dashboard/details/details-layout";
import LeaveDetailsList from "@/components/dashboard/details/leave-details-list";
import OutOfficeDetailsList from "@/components/dashboard/details/out-office-details-list";
import { canViewRequestScope } from "@/lib/auth/roles";
import { requireAuth } from "@/lib/auth/permissions";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { countApprovalMetricDetails, getApprovalMetricDetails } from "@/lib/dashboard/queries";
import { countScopedLeaveRequests, getScopedLeaveRequests } from "@/lib/leave/queries";
import { countScopedOutOfficeRequests, getScopedOutOfficeRequests } from "@/lib/out-office/queries";
import { pageOf, parsePageRequest, type PageParams } from "@/lib/pagination";
import { validDate } from "@/lib/validation/date";
import { isUuid } from "@/lib/validation/uuid";
import { getFilterOptionsInScope, getUsersInScope } from "@/lib/db/queries/users";
import MobileCollapse from "@/components/shared/mobile-collapse";
import DetailsFilterForm from "@/components/dashboard/details-filter-form";

function validUuid(value?: string): string | undefined {
  return isUuid(value) ? value : undefined;
}

const leaveLabels: Record<string, string> = {
  ALL: "Tất cả đơn nghỉ phép",
  PENDING: "Đơn nghỉ phép chờ duyệt",
  APPROVED_BY_LEAD: "Đơn nghỉ phép chờ Giám đốc",
  WAITING_FOR_DOC: "Đơn nghỉ phép chờ nộp giấy",
  COMPLETED: "Đơn nghỉ phép hoàn tất",
  PENDING_GROUP: "Đơn nghỉ phép đang chờ xử lý",
  APPROVED_GROUP: "Đơn nghỉ phép đã được duyệt",
  REJECTED: "Đơn nghỉ phép bị từ chối",
  CANCELLED: "Đơn nghỉ phép đã hủy",
};
const outOfficeLabels: Record<string, string> = {
  ALL: "Tất cả đơn ra ngoài",
  PENDING: "Đơn ra ngoài đang chờ",
  APPROVED: "Đơn ra ngoài chờ xác nhận ra/về",
  RECORDED: "Đơn đi muộn đã ghi nhận (không cần duyệt)",
  TRACKED: "Đơn ra ngoài đang thực hiện hoặc đã hoàn tất",
  COMPLETED: "Đơn ra ngoài đã hoàn tất",
  REJECTED: "Đơn ra ngoài bị từ chối",
  CANCELLED: "Đơn ra ngoài đã hủy",
};

export const metadata = { title: "Chi tiết thống kê | Tri Thức Việt" };

export default async function DashboardDetailsPage(
  props: {
    searchParams?: Promise<PageParams & {
      type?: string;
      status?: string;
      scope?: string;
      from?: string;
      to?: string;
      late?: string;
      lateEarly?: string;
      actual?: string;
      overtime?: string;
      long?: string;
      employeeId?: string;
      departmentId?: string;
      requestId?: string;
      sort?: string;
    }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  const type = searchParams?.type === "out-office"
    ? "out-office"
    : searchParams?.type === "approval"
      ? "approval"
      : "leave";
  const scope = searchParams?.scope === "mine" ? "mine" : "report";
  const fromDate = validDate(searchParams?.from);
  const toDate = validDate(searchParams?.to);
  const pageRequest = parsePageRequest(searchParams ?? {});
  const dateDescription = fromDate || toDate
    ? ` · ${fromDate || "đầu kỳ"} → ${toDate || "hiện tại"}`
    : "";

  if (type === "approval") {
    const { controls, rowLimit } = pageOf(pageRequest, await countApprovalMetricDetails(user, fromDate, toDate));
    const rows = await getApprovalMetricDetails(user, fromDate, toDate, rowLimit);
    return (
      <DetailsLayout
        title="Chi tiết thời gian duyệt"
        description={`Lịch sử thao tác được tính trong phạm vi ${getUserDataScopeLabel(user)}${dateDescription}.`}
        pagination={{ params: { type, scope, from: fromDate, to: toDate }, controls }}
      >
        <ApprovalMetricList rows={rows} />
      </DetailsLayout>
    );
  }

  const labels = type === "leave" ? leaveLabels : outOfficeLabels;
  const longLeaveOnly = type === "leave" && searchParams?.long === "1";
  const status =
    searchParams?.status && labels[searchParams.status]
      ? searchParams.status
      : longLeaveOnly
        ? "APPROVED_GROUP"
        : "ALL";
  const requestId = validUuid(searchParams?.requestId);
  const title = requestId
    ? type === "leave"
      ? "Chi tiết đơn nghỉ phép"
      : "Chi tiết đơn ra ngoài"
    : longLeaveOnly
      ? "Đơn nghỉ phép trên 2 ngày"
      : labels[status];
  const lateReturn = type === "out-office" && searchParams?.late === "1";
  const lateEarlyOnly = type === "out-office" && searchParams?.lateEarly === "1";
  const actualTracking = type === "out-office" && searchParams?.actual === "1";
  const overtimeOnly = actualTracking && searchParams?.overtime === "1";
  const employeeId =
    scope === "mine" ? user.id : validUuid(searchParams?.employeeId);
  const departmentId =
    searchParams?.departmentId === "none"
      ? "none"
      : validUuid(searchParams?.departmentId);
  // Sắp xếp "trễ nhiều nhất" chỉ có nghĩa với danh sách đơn ra ngoài.
  const sort: "latest" | "delay" =
    type === "out-office" && searchParams?.sort === "delay" ? "delay" : "latest";
  // Tham số cố định của thống kê, giữ nguyên khi người dùng đổi bộ lọc.
  const baseParams: Record<string, string> = { type, status, scope };
  if (lateReturn) baseParams.late = "1";
  if (lateEarlyOnly) baseParams.lateEarly = "1";
  if (actualTracking) baseParams.actual = "1";
  if (overtimeOnly) baseParams.overtime = "1";
  if (longLeaveOnly) baseParams.long = "1";
  const listParams: Record<string, string | undefined> = {
    ...baseParams,
    from: fromDate,
    to: toDate,
    employeeId: scope === "mine" ? undefined : employeeId,
    departmentId,
    requestId,
    sort: sort === "delay" ? sort : undefined,
  };
  const showEmployeeFilters = scope !== "mine";
  const [filterUsers, filterOptions] =
    requestId || !showEmployeeFilters
      ? [[], { departments: [], teams: [] }]
      : await Promise.all([
          getUsersInScope(
            user,
            departmentId && departmentId !== "none" ? departmentId : undefined,
          ),
          getFilterOptionsInScope(user),
        ]);
  const filterForm = requestId ? null : (
    <MobileCollapse label="Bộ lọc">
      <DetailsFilterForm
        hiddenParams={searchParams?.pageSize ? { ...baseParams, pageSize: searchParams.pageSize } : baseParams}
        fromDate={fromDate}
        toDate={toDate}
        departmentId={departmentId}
        employeeId={scope === "mine" ? undefined : employeeId}
        sort={sort}
        showEmployeeFilters={showEmployeeFilters}
        showSort={type === "out-office"}
        departments={filterOptions.departments}
        users={filterUsers}
      />
    </MobileCollapse>
  );

  const description = `Phạm vi: ${scope === "mine" ? "Đơn cá nhân của tôi" : getUserDataScopeLabel(user)}${dateDescription}`;
  const listProps = { showEmployee: scope !== "mine", linkEmployee: canViewRequestScope(user) };

  if (type === "leave") {
    const filter = {
      status,
      requestId,
      employeeId,
      departmentId,
      fromDate,
      toDate,
      durationOverTwoDays: longLeaveOnly,
    };
    const { controls, rowLimit } = pageOf(pageRequest, await countScopedLeaveRequests(user, filter));
    const requests = await getScopedLeaveRequests(user, filter, rowLimit);
    return (
      <DetailsLayout title={title} description={description} filters={filterForm} pagination={{ params: listParams, controls }}>
        <LeaveDetailsList requests={requests} {...listProps} />
      </DetailsLayout>
    );
  }

  const filter = {
    status,
    lateReturn,
    lateEarlyOnly,
    actualTracking,
    overtimeOnly,
    requestId,
    employeeId,
    departmentId,
    fromDate,
    toDate,
    sort,
  };
  const { controls, rowLimit } = pageOf(pageRequest, await countScopedOutOfficeRequests(user, filter));
  const requests = await getScopedOutOfficeRequests(user, filter, rowLimit);
  return (
    <DetailsLayout
      title={
        requestId
          ? title
          : overtimeOnly
            ? "Đơn ra ngoài có tăng ca (sau 18:00)"
            : actualTracking
              ? "Theo dõi thực tế đơn ra ngoài"
              : lateReturn
                ? "Chi tiết lượt ra ngoài về muộn"
                : lateEarlyOnly
                  ? "Đơn đi muộn / về sớm"
                  : title
      }
      description={description}
      note={
        actualTracking &&
        "Thực tế (Kế toán chốt) = giờ Kế toán xác nhận về − giờ Bảo vệ xác nhận ra. Lệch lịch ra/về so với giờ đăng ký trên đơn, chỉ dùng để nhắc nhở."
      }
      filters={filterForm}
      pagination={{ params: listParams, controls }}
    >
      <OutOfficeDetailsList
        requests={requests}
        lateReturn={lateReturn}
        lateEarlyOnly={lateEarlyOnly}
        actualTracking={actualTracking}
        {...listProps}
      />
    </DetailsLayout>
  );
}
