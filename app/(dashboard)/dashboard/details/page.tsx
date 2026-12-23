import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import Link from "next/link";
import { requireAuth } from "@/lib/auth/permissions";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { getApprovalMetricDetails } from "@/lib/dashboard/queries";
import { getScopedLeaveRequests } from "@/lib/leave/queries";
import { getScopedOutOfficeRequests } from "@/lib/out-office/queries";
import LeaveStatusBadge from "@/components/leave/leave-status-badge";
import OutOfficeStatusBadge from "@/components/out-office/out-office-status-badge";
import SimplePagination from "@/components/shared/simple-pagination";
import { formatIsoDateVN, formatIsoDateRangeVN } from "@/lib/date-time";
import TimeDeviationBadge, { OvertimeBadges } from "@/components/out-office/time-deviation-badge";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import { getFilterOptionsInScope, getUsersInScope } from "@/lib/db/queries/users";
import DetailsFilterForm from "@/components/dashboard/details-filter-form";
import OutOfficeRequestPreview from "@/components/out-office/request-preview-dialog";

const formatActualDuration = (minutes: number | null | undefined) =>
  minutes === null || minutes === undefined ? "—" : formatMinutesVN(minutes);

function validDate(value?: string): string | undefined {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return undefined;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
    ? value
    : undefined;
}

function validUuid(value?: string): string | undefined {
  return value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value)
    ? value
    : undefined;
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
    searchParams?: Promise<{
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
      page?: string;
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
  const pageNumber = Math.max(1, Math.min(100_000, Number(searchParams?.page) || 1));
  const pagination = { limit: 25, offset: (pageNumber - 1) * 25 };
  const dateDescription = fromDate || toDate
    ? ` · ${fromDate || "đầu kỳ"} → ${toDate || "hiện tại"}`
    : "";

  if (type === "approval") {
    const rows = await getApprovalMetricDetails(user, fromDate, toDate, pagination);
    const hasNext = rows.length > 25;
    const params = new URLSearchParams({ type, scope });
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    const pageHref = (nextPage: number) => {
      const next = new URLSearchParams(params);
      if (nextPage > 1) next.set("page", String(nextPage));
      return `/dashboard/details?${next.toString()}`;
    };
    const actionLabels: Record<string, string> = {
      APPROVED_LEAD: "Duyệt cấp 1",
      APPROVED_DIRECTOR: "Duyệt cấp 2",
      APPROVED_ADMIN: "Quản trị hệ thống duyệt",
      REJECTED: "Từ chối",
    };
    return (
      <main className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <Link href="/" className="text-xs font-semibold text-emerald-800 hover:underline">← Quay lại tổng quan</Link>
          <h1 className="mt-2 text-2xl font-black text-slate-900">Chi tiết thời gian duyệt</h1>
          <p className="mt-1 text-sm text-slate-600">Lịch sử thao tác được tính trong phạm vi {getUserDataScopeLabel(user)}{dateDescription}.</p>
        </header>
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <ul className="divide-y divide-slate-100 md:hidden">
            {rows.slice(0, 25).map((row) => (
              <li key={row.id}>
                <Link href={row.request_type === "LEAVE" ? `/leave/${row.request_id}` : `/out-office/${row.request_id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-900">{row.employee_name}</p>
                    <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"} · {row.request_type === "LEAVE" ? "Nghỉ phép" : "Ra ngoài"} · {formatIsoDateVN(row.request_date)}</p>
                    <p className="mt-1 text-xs text-slate-700">{actionLabels[row.action] || row.action}</p>
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-xs font-semibold text-emerald-800">{Number(row.elapsed_hours || 0).toFixed(1)} giờ →</span>
                </Link>
              </li>
            ))}
            {rows.length === 0 && <li className="px-4 py-10 text-center text-sm text-slate-500">Chưa có lịch sử xử lý trong kỳ và phạm vi này.</li>}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">Nhân viên</th>
                  <th className="px-4 py-3">Loại đơn</th>
                  <th className="px-4 py-3">Ngày đơn</th>
                  <th className="px-4 py-3">Thao tác</th>
                  <th className="px-4 py-3">Thời gian từ lúc tạo</th>
                  <th className="px-4 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.slice(0, 25).map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {row.employee_name}
                      <span className="block text-xs font-normal text-slate-500">{row.department_name || "Chưa phân bổ"}</span>
                    </td>
                    <td className="px-4 py-3">{row.request_type === "LEAVE" ? "Nghỉ phép" : "Ra ngoài"}</td>
                    <td className="whitespace-nowrap px-4 py-3">{formatIsoDateVN(row.request_date)}</td>
                    <td className="px-4 py-3">{actionLabels[row.action] || row.action}</td>
                    <td className="px-4 py-3">{Number(row.elapsed_hours || 0).toFixed(1)} giờ</td>
                    <td className="px-4 py-3">
                      <Link
                        href={row.request_type === "LEAVE" ? `/leave/${row.request_id}` : `/out-office/${row.request_id}`}
                        className="font-semibold text-emerald-800 hover:underline"
                      >Mở đơn →</Link>
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={6} className="px-4 py-10 text-center text-sm text-slate-500">Chưa có lịch sử xử lý trong kỳ và phạm vi này.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          <SimplePagination variant="footer" page={pageNumber} hasNext={hasNext} hrefFor={pageHref} />
        </section>
      </main>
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
  const listHref = (nextPage: number) => {
    const params = new URLSearchParams(baseParams);
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (scope !== "mine" && employeeId) params.set("employeeId", employeeId);
    if (departmentId) params.set("departmentId", departmentId);
    if (requestId) params.set("requestId", requestId);
    if (sort === "delay") params.set("sort", "delay");
    if (nextPage > 1) params.set("page", String(nextPage));
    return `/dashboard/details?${params.toString()}`;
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
    <DetailsFilterForm
      hiddenParams={baseParams}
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
  );

  if (type === "leave") {
    const rows = await getScopedLeaveRequests(
      user,
      {
        status,
        requestId,
        employeeId,
        departmentId,
        fromDate,
        toDate,
        durationOverTwoDays: longLeaveOnly,
      },
      pagination,
    );
    const hasNext = rows.length > 25;
    const requests = rows.slice(0, 25);
    return (
      <main className="mx-auto max-w-6xl space-y-5">
        <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
          <Link href="/" className="text-xs font-semibold text-emerald-800 hover:underline">← Quay lại tổng quan</Link>
          <h1 className="mt-2 text-2xl font-black text-slate-900">{title}</h1>
          <p className="mt-1 text-sm text-slate-600">Phạm vi: {scope === "mine" ? "Đơn cá nhân của tôi" : getUserDataScopeLabel(user)}{dateDescription}</p>
        </header>
        {filterForm}
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <ul className="divide-y divide-slate-100 md:hidden">
            {requests.map((row) => (
              <li key={row.id}>
                <Link href={`/leave/${row.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                  <div className="min-w-0">
                    {scope !== "mine" && <p className="truncate font-semibold text-slate-900">{row.employee_name}</p>}
                    {scope !== "mine" && <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"}</p>}
                    <p className="mt-1 text-sm text-slate-800"><span className="whitespace-nowrap">{formatIsoDateRangeVN(row.start_date, row.end_date)}</span> <span className="whitespace-nowrap text-slate-500">· {row.duration_days} ngày</span></p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">{row.reason || "—"}</p>
                  </div>
                  <div className="shrink-0"><LeaveStatusBadge status={row.status} /></div>
                </Link>
              </li>
            ))}
            {requests.length === 0 && <li className="px-4 py-10 text-center text-sm text-slate-500">Không có đơn phù hợp với thống kê này.</li>}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="min-w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
                <tr>
                  {scope !== "mine" && <th className="px-4 py-3">Nhân viên</th>}
                  <th className="px-4 py-3">Thời gian nghỉ</th>
                  <th className="hidden px-4 py-3 xl:table-cell">Lý do</th>
                  <th className="px-4 py-3">Trạng thái</th>
                  <th className="px-4 py-3">Chi tiết</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50">
                    {scope !== "mine" && (
                      <td className="px-4 py-3">
                        <p className="font-semibold text-slate-900"><EmployeeRequestsLink kind="leave" employeeId={row.employee_id} name={row.employee_name} enabled={canViewRequestScope(user)} /></p>
                        <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"}</p>
                      </td>
                    )}
                    <td className="whitespace-nowrap px-4 py-3">
                      <p>{formatIsoDateRangeVN(row.start_date, row.end_date)}</p>
                      <p className="text-xs text-slate-500">{row.duration_days} ngày</p>
                    </td>
                    <td className="hidden px-4 py-3 xl:table-cell" title={row.reason || ""}><div className="min-w-[10rem] max-w-[18rem] whitespace-normal break-words line-clamp-2">{row.reason || "—"}</div></td>
                    <td className="px-4 py-3"><LeaveStatusBadge status={row.status} /></td>
                    <td className="whitespace-nowrap px-4 py-3"><Link href={`/leave/${row.id}`} className="font-semibold text-emerald-800 hover:underline">Mở đơn →</Link></td>
                  </tr>
                ))}
                {requests.length === 0 && <tr><td colSpan={100} className="px-4 py-10 text-center text-sm text-slate-500">Không có đơn phù hợp với thống kê này.</td></tr>}
              </tbody>
            </table>
          </div>
          <SimplePagination variant="footer" page={pageNumber} hasNext={hasNext} hrefFor={listHref} />
        </section>
      </main>
    );
  }

  const rows = await getScopedOutOfficeRequests(
    user,
    {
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
    },
    pagination,
  );
  const hasNext = rows.length > 25;
  const requests = rows.slice(0, 25);
  const delayText = (minutes: number | null | undefined) =>
    minutes != null && minutes > 0 ? formatMinutesVN(minutes) : "—";
  return (
    <main className="mx-auto max-w-6xl space-y-5">
      <header className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <Link href="/" className="text-xs font-semibold text-emerald-800 hover:underline">← Quay lại tổng quan</Link>
        <h1 className="mt-2 text-2xl font-black text-slate-900">{requestId ? title : overtimeOnly ? "Đơn ra ngoài có tăng ca (sau 18:00)" : actualTracking ? "Theo dõi thực tế đơn ra ngoài" : lateReturn ? "Chi tiết lượt ra ngoài về muộn" : lateEarlyOnly ? "Đơn đi muộn / về sớm" : title}</h1>
        <p className="mt-1 text-sm text-slate-600">Phạm vi: {scope === "mine" ? "Đơn cá nhân của tôi" : getUserDataScopeLabel(user)}{dateDescription}</p>
        {actualTracking && <p className="mt-2 rounded-lg bg-sky-50 px-3 py-2 text-xs leading-5 text-sky-900">Thực tế (Kế toán chốt) = giờ Kế toán xác nhận về − giờ Bảo vệ xác nhận ra. Lệch lịch ra/về so với giờ đăng ký trên đơn, chỉ dùng để nhắc nhở.</p>}
      </header>
      {filterForm}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <ul className="divide-y divide-slate-100 md:hidden">
          {requests.map((row) => (
            <li key={row.id}>
              <Link href={`/out-office/${row.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50">
                <div className="min-w-0">
                  {scope !== "mine" && <p className="truncate font-semibold text-slate-900">{row.employee_name}</p>}
                  {scope !== "mine" && <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"}</p>}
                  <p className="mt-1 text-sm text-slate-800">{lateEarlyOnly && <span className="font-semibold">{row.request_kind === "LATE_ARRIVAL" ? "Đi muộn" : "Về sớm"} · </span>}<span className="whitespace-nowrap">{formatIsoDateVN(row.request_date)}</span> <span className="whitespace-nowrap text-slate-500">· {row.start_time}–{row.end_time}</span></p>
                  {(lateReturn || actualTracking) && <p className="text-xs text-slate-600">Giờ về: {formatIsoDateVN(row.effective_return_at || row.actual_return_at) || "—"}</p>}
                  {lateReturn && <p className="text-xs font-bold text-rose-700">Trễ {delayText(row.return_delta_minutes)}</p>}
                  {actualTracking && <div className="mt-1 flex flex-wrap gap-1"><TimeDeviationBadge prefix="Ra" minutes={row.departure_delta_minutes} /><TimeDeviationBadge prefix="Về" minutes={row.return_delta_minutes} /><OvertimeBadges returnDeltaMinutes={row.return_delta_minutes} countedLate={row.return_counted_late} overtimeMinutes={row.overtime_minutes} overtimeCap={row.overtime_cap_minutes} /></div>}
                  {actualTracking && <p className="text-xs font-semibold text-slate-700">Kế toán chốt: {formatActualDuration(row.actual_duration_minutes)}</p>}
                  <p className="mt-0.5 truncate text-xs text-slate-500">{row.reason || "—"}</p>
                </div>
                <div className="max-w-[7rem] shrink-0"><OutOfficeStatusBadge status={row.status} wrap /></div>
              </Link>
            </li>
          ))}
          {requests.length === 0 && <li className="px-4 py-10 text-center text-sm text-slate-500">Không có đơn phù hợp với thống kê này.</li>}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
              <tr>
                {scope !== "mine" && <th className="px-4 py-3">Nhân viên</th>}
                {lateEarlyOnly && <th className="px-4 py-3">Loại đơn</th>}
                <th className="px-4 py-3">Ngày / giờ đăng ký</th>
                {(lateReturn || actualTracking) && <th className="px-4 py-3">{lateReturn ? "Giờ về / trễ" : "Giờ về / thực tế"}</th>}
                <th className="hidden px-4 py-3 xl:table-cell">Lý do</th>
                {actualTracking && <th className="px-4 py-3">Xem đơn</th>}
                <th className="px-4 py-3">Trạng thái</th>
                <th className="px-4 py-3">Chi tiết</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {requests.map((row) => (
                <tr key={row.id} className="hover:bg-slate-50">
                  {scope !== "mine" && (
                    <td className="px-4 py-3">
                      <p className="font-semibold text-slate-900"><EmployeeRequestsLink kind="out-office" employeeId={row.employee_id} name={row.employee_name} enabled={canViewRequestScope(user)} /></p>
                      <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"}</p>
                    </td>
                  )}
                  {lateEarlyOnly && <td className="px-4 py-3 font-semibold">{row.request_kind === "LATE_ARRIVAL" ? "Đi muộn" : "Về sớm"}</td>}
                  <td className="whitespace-nowrap px-4 py-3">
                    <p>{formatIsoDateVN(row.request_date)}</p>
                    <p className="text-xs tabular-nums text-slate-500">{row.start_time}–{row.end_time}</p>
                  </td>
                  {(lateReturn || actualTracking) && (
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="tabular-nums">{formatIsoDateVN(row.effective_return_at || row.actual_return_at) || "—"}</p>
                      {lateReturn && <p className="text-xs font-bold text-rose-700">Trễ {delayText(row.return_delta_minutes)}</p>}
                      {actualTracking && (
                        <>
                          <p className="text-xs font-semibold text-slate-700">Kế toán chốt: {formatActualDuration(row.actual_duration_minutes)}</p>
                          {(row.departure_delta_minutes != null || row.return_delta_minutes != null) && (
                            <div className="mt-1 flex flex-wrap gap-1">
                              <TimeDeviationBadge prefix="Ra" minutes={row.departure_delta_minutes} />
                              <TimeDeviationBadge prefix="Về" minutes={row.return_delta_minutes} />
                              <OvertimeBadges
                                returnDeltaMinutes={row.return_delta_minutes}
                                countedLate={row.return_counted_late}
                                overtimeMinutes={row.overtime_minutes}
                                overtimeCap={row.overtime_cap_minutes}
                              />
                            </div>
                          )}
                        </>
                      )}
                    </td>
                  )}
                  <td className="hidden px-4 py-3 xl:table-cell" title={row.reason || ""}><div className="min-w-[10rem] max-w-[18rem] whitespace-normal break-words line-clamp-2">{row.reason || "—"}</div></td>
                  {actualTracking && (
                    <td className="whitespace-nowrap px-4 py-3">
                      <OutOfficeRequestPreview
                        requestId={row.id}
                        employeeName={row.employee_name}
                        hasReturnPhoto={Boolean(row.has_return_photo)}
                        returnDocumentFileName={row.return_document_file_name ?? null}
                      />
                    </td>
                  )}
                  <td className="px-4 py-3"><OutOfficeStatusBadge status={row.status} /></td>
                  <td className="whitespace-nowrap px-4 py-3"><Link href={`/out-office/${row.id}`} className="font-semibold text-emerald-800 hover:underline">Mở đơn →</Link></td>
                </tr>
              ))}
              {requests.length === 0 && <tr><td colSpan={100} className="px-4 py-10 text-center text-sm text-slate-500">Không có đơn phù hợp với thống kê này.</td></tr>}
            </tbody>
          </table>
        </div>
        <SimplePagination variant="footer" page={pageNumber} hasNext={hasNext} hrefFor={listHref} />
      </section>
    </main>
  );
}
