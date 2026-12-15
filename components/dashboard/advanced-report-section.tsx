import { CalendarDays, Clock3, UsersRound } from "lucide-react";
import Link from "next/link";
import type {
  AbsenceTrendGrouping,
  AbsenceTrendItem,
  HrAdvancedReport,
  ScopeReport,
  DashboardStatusFilters,
} from "@/lib/dashboard/queries";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import { formatIsoDateRangeVN, formatIsoDateVN } from "@/lib/date-time";
import {
  buildLeaveDetailsHref,
  buildLeaveRankingHref,
} from "@/lib/dashboard/detail-links";

function formatNumber(value: number, digits = 0) {
  return Number(value.toFixed(digits)).toLocaleString("vi-VN");
}

// Số 0 hiển thị nhạt để các số có giá trị nổi bật hơn
function numberTone(value: number, tone = "text-slate-900") {
  return value === 0 ? "text-slate-600" : tone;
}

export default function AdvancedReportSection({
  report,
  scopeReport,
  trend,
  trendGrouping,
  reportFrom,
  reportTo,
  statusFilters,
}: {
  report: HrAdvancedReport;
  scopeReport: ScopeReport;
  trend: AbsenceTrendItem[];
  trendGrouping: AbsenceTrendGrouping;
  reportFrom?: string;
  reportTo?: string;
  statusFilters: DashboardStatusFilters;
}) {
  const leaveDetailStatus =
    statusFilters.leaveStatus === "ALL"
      ? "APPROVED_GROUP"
      : statusFilters.leaveStatus;
  const outOfficeDetailStatus =
    statusFilters.outOfficeStatus === "ALL"
      ? "TRACKED"
      : statusFilters.outOfficeStatus;
  const completedOutOfficeDetailStatus =
    statusFilters.outOfficeStatus === "ALL"
      ? "COMPLETED"
      : statusFilters.outOfficeStatus;
  // Dùng chung cho từng phòng ban và dòng tổng (scopeReport.totals)
  const leaveEmployeesForDepartment = (
    department: Pick<ScopeReport["totals"], "leaveEmployees" | "leaveFilteredEmployees">,
  ) =>
    statusFilters.leaveStatus === "ALL"
      ? department.leaveEmployees
      : department.leaveFilteredEmployees;
  const outOfficeEmployeesForDepartment = (
    department: Pick<
      ScopeReport["totals"],
      "outOfficeEmployees" | "outOfficeFilteredEmployees"
    >,
  ) =>
    statusFilters.outOfficeStatus === "ALL"
      ? department.outOfficeEmployees
      : department.outOfficeFilteredEmployees;
  // Số đơn tương ứng (cùng điều kiện trạng thái với số người, khớp trang chi tiết)
  type RequestCountSource = Pick<
    ScopeReport["totals"],
    | "leaveApproved"
    | "leaveFilteredRequests"
    | "outOfficeApproved"
    | "outOfficeCompleted"
    | "outOfficeTotal"
  >;
  const leaveRequestsOf = (item: RequestCountSource) =>
    statusFilters.leaveStatus === "ALL"
      ? item.leaveApproved
      : item.leaveFilteredRequests;
  const outOfficeRequestsOf = (item: RequestCountSource) =>
    statusFilters.outOfficeStatus === "ALL"
      ? item.outOfficeApproved + item.outOfficeCompleted
      : item.outOfficeTotal;
  const maxTrendEmployees = Math.max(
    1,
    ...trend.map((item) =>
      Math.max(item.leaveEmployees, item.outOfficeEmployees),
    ),
  );
  const isTrendScrollable = trend.length > 8;
  const departments = [...scopeReport.departments].sort(
    (a, b) =>
      leaveEmployeesForDepartment(b) - leaveEmployeesForDepartment(a),
  );
  const maxDepartmentEmployees = Math.max(
    1,
    ...departments.map((item) =>
      Math.max(
        leaveEmployeesForDepartment(item),
        outOfficeEmployeesForDepartment(item),
      ),
    ),
  );
  const totalLeaveEmployees =
    statusFilters.leaveStatus === "ALL"
      ? scopeReport.totals.leaveEmployees
      : scopeReport.totals.leaveFilteredEmployees;
  const totalOutOfficeEmployees =
    statusFilters.outOfficeStatus === "ALL"
      ? scopeReport.totals.outOfficeEmployees
      : scopeReport.totals.outOfficeFilteredEmployees;
  const groupingLabel = {
    day: "ngày",
    week: "tuần",
    month: "tháng",
    year: "năm",
  }[trendGrouping];
  const leaveDetailsHref = (
    fromDate = reportFrom,
    toDate = reportTo,
    employeeId?: string,
    departmentId?: string | null,
  ) =>
    buildLeaveDetailsHref({
      leaveStatus: statusFilters.leaveStatus,
      fromDate,
      toDate,
      employeeId,
      departmentId,
    });
  const leaveRequestDetailsHref = (requestId: string) => {
    const params = new URLSearchParams({
      type: "leave",
      status: leaveDetailStatus,
      scope: "report",
      requestId,
    });
    if (reportFrom) params.set("from", reportFrom);
    if (reportTo) params.set("to", reportTo);
    return `/dashboard/details?${params.toString()}`;
  };
  const outOfficeDetailsHref = (
    status: string,
    late = false,
    actual = false,
    fromDate = reportFrom,
    toDate = reportTo,
    employeeId?: string,
    departmentId?: string | null,
    overtime = false,
  ) => {
    const params = new URLSearchParams({
      type: "out-office",
      status,
      scope: "report",
    });
    if (late) params.set("late", "1");
    if (actual || overtime) params.set("actual", "1");
    if (overtime) params.set("overtime", "1");
    if (fromDate) params.set("from", fromDate);
    if (toDate) params.set("to", toDate);
    if (employeeId) params.set("employeeId", employeeId);
    if (departmentId !== undefined) {
      params.set("departmentId", departmentId ?? "none");
    }
    return `/dashboard/details?${params.toString()}`;
  };
  const outOfficeRequestDetailsHref = (requestId: string) => {
    const params = new URLSearchParams({
      type: "out-office",
      status: completedOutOfficeDetailStatus,
      scope: "report",
      late: "1",
      actual: "1",
      requestId,
    });
    if (reportFrom) params.set("from", reportFrom);
    if (reportTo) params.set("to", reportTo);
    return `/dashboard/details?${params.toString()}`;
  };
  const longLeaveDetailsHref = () => {
    const params = new URLSearchParams({
      type: "leave",
      status: leaveDetailStatus,
      scope: "report",
      long: "1",
    });
    if (reportFrom) params.set("from", reportFrom);
    if (reportTo) params.set("to", reportTo);
    return `/dashboard/details?${params.toString()}`;
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section
          className={`rounded-2xl border bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 xl:col-span-7 ${
            report.longLeaveCount > 0
              ? "border-amber-200/80 border-t-4 border-t-amber-500"
              : "border-slate-200/80"
          }`}
        >
          <div className="mb-5">
            <div>
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
                Số nhân viên có đơn theo thời gian
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {statusFilters.leaveStatus === "ALL" &&
                statusFilters.outOfficeStatus === "ALL"
                  ? "Số người có đơn đã duyệt trong kỳ"
                  : "Số người có đơn theo trạng thái đã chọn"}{" "}
                · theo {groupingLabel}
              </p>
            </div>
          </div>
          <div className="mb-3 flex flex-wrap gap-4 text-[13px] font-medium text-slate-600">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" />
              Nghỉ phép
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
              Ra ngoài
            </span>
          </div>
          {trend.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">
              Chưa có dữ liệu trong kỳ.
            </p>
          ) : (
            <div
              className="overflow-x-auto pb-2"
              dir={isTrendScrollable ? "rtl" : "ltr"}
            >
              {/* rtl: khung cuộn mở sẵn ở kỳ mới nhất (bên phải); nội dung bên trong vẫn trái → phải */}
              <div
                dir="ltr"
                className={`items-end gap-3 border-b border-l border-slate-200 px-3 pb-2 ${
                  isTrendScrollable
                    ? "flex min-w-max"
                    : "grid w-full"
                }`}
                style={
                  isTrendScrollable
                    ? undefined
                    : {
                        gridTemplateColumns: `repeat(${trend.length}, minmax(0, 1fr))`,
                      }
                }
              >
                {trend.map((item) => (
                  <div
                    key={item.period}
                    className={`flex min-w-0 flex-col items-center ${
                      isTrendScrollable
                        ? trendGrouping === "week"
                          ? "w-24 shrink-0"
                          : "w-16 shrink-0"
                        : ""
                    }`}
                    title={`${item.period}: nghỉ phép ${item.leaveEmployees} người, ${item.leaveRequests} đơn; ra ngoài ${item.outOfficeEmployees} người, ${item.outOfficeRequests} đơn`}
                  >
                    <div className="flex h-36 items-end gap-1">
                      <Link
                        href={leaveDetailsHref(item.fromDate, item.toDate)}
                        aria-label={`Xem đơn nghỉ phép ${item.period}`}
                        className="flex h-full w-7 flex-col items-center justify-end rounded-t hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                      >
                        <span
                          className={`mb-1 text-sm font-bold tabular-nums ${numberTone(item.leaveEmployees, "text-emerald-700")}`}
                        >
                          {item.leaveEmployees}
                        </span>
                        <div
                          className="w-3 rounded-t bg-emerald-500"
                          style={{
                            height: `${(item.leaveEmployees / maxTrendEmployees) * 78}%`,
                            minHeight: item.leaveEmployees ? "3px" : "0",
                          }}
                        />
                      </Link>
                      <Link
                        href={outOfficeDetailsHref(
                          outOfficeDetailStatus,
                          false,
                          false,
                          item.fromDate,
                          item.toDate,
                        )}
                        aria-label={`Xem đơn ra ngoài ${item.period}`}
                        className="flex h-full w-7 flex-col items-center justify-end rounded-t hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                      >
                        <span
                          className={`mb-1 text-sm font-bold tabular-nums ${numberTone(item.outOfficeEmployees, "text-blue-700")}`}
                        >
                          {item.outOfficeEmployees}
                        </span>
                        <div
                          className="w-3 rounded-t bg-blue-500"
                          style={{
                            height: `${(item.outOfficeEmployees / maxTrendEmployees) * 78}%`,
                            minHeight: item.outOfficeEmployees ? "3px" : "0",
                          }}
                        />
                      </Link>
                    </div>
                    <span className="mt-2 whitespace-nowrap text-xs text-slate-500">
                      {item.period}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 xl:col-span-5">
          <div className="mb-5">
            <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
              Theo phòng ban
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Nhân viên có đơn theo trạng thái đang lọc
            </p>
          </div>
          <div className="mb-4 flex gap-4 text-xs text-slate-500">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
              Nghỉ phép
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-blue-500" />
              Ra ngoài
            </span>
          </div>
          {departments.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Chưa có dữ liệu phòng ban.
            </p>
          ) : (
            <div className="space-y-4">
              {departments.map((department) => {
                const leaveRequests = leaveRequestsOf(department);
                const outOfficeRequests = outOfficeRequestsOf(department);
                const leaveEmployees =
                  leaveEmployeesForDepartment(department);
                const outOfficeEmployees =
                  outOfficeEmployeesForDepartment(department);
                const leaveHref = leaveDetailsHref(
                  reportFrom,
                  reportTo,
                  undefined,
                  department.departmentId,
                );
                const outOfficeHref = outOfficeDetailsHref(
                  outOfficeDetailStatus,
                  false,
                  false,
                  reportFrom,
                  reportTo,
                  undefined,
                  department.departmentId,
                );
                const departmentHref =
                  leaveEmployees > 0 ? leaveHref : outOfficeHref;
                return (
                  <div key={department.departmentId || "unassigned"}>
                    <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                      <Link
                        href={departmentHref}
                        className="truncate text-slate-600 hover:text-emerald-800 hover:underline"
                      >
                        {department.departmentName}
                      </Link>
                      <span className="flex shrink-0 items-center gap-1 text-lg font-bold tabular-nums">
                        <Link
                          href={leaveHref}
                          aria-label={`Xem đơn nghỉ phép của ${department.departmentName}`}
                          className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline sm:min-h-8 sm:min-w-8 ${numberTone(leaveEmployees, "text-emerald-800")}`}
                        >
                          {leaveEmployees}
                        </Link>
                        <span className="font-normal text-slate-300">/</span>
                        <Link
                          href={outOfficeHref}
                          aria-label={`Xem đơn ra ngoài của ${department.departmentName}`}
                          className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline sm:min-h-8 sm:min-w-8 ${numberTone(outOfficeEmployees, "text-blue-700")}`}
                        >
                          {outOfficeEmployees}
                        </Link>
                      </span>
                    </div>
                    <p className="-mt-1 mb-1 text-right text-xs tabular-nums text-slate-500">
                      {formatNumber(leaveRequests)} đơn nghỉ phép ·{" "}
                      {formatNumber(outOfficeRequests)} đơn ra ngoài
                    </p>
                    <div className="space-y-1">
                      {/* Thanh chỉ để minh hoạ; link nằm ở 2 số liệu phía trên (vùng chạm đủ lớn) */}
                      <div
                        aria-hidden="true"
                        className="h-2 overflow-hidden rounded-full bg-slate-100"
                      >
                        <span
                          className="block h-full rounded-full bg-emerald-500"
                          style={{
                            width: `${(leaveEmployees / maxDepartmentEmployees) * 100}%`,
                          }}
                        />
                      </div>
                      <div
                        aria-hidden="true"
                        className="h-1.5 overflow-hidden rounded-full bg-slate-100"
                      >
                        <span
                          className="block h-full rounded-full bg-blue-500"
                          style={{
                            width: `${(outOfficeEmployees / maxDepartmentEmployees) * 100}%`,
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
              {/* Dòng tổng = cộng các phòng ban ở trên */}
              <div className="border-t border-slate-200 pt-3">
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="font-bold uppercase tracking-wide text-slate-700">
                    Tổng
                  </span>
                  <span className="flex shrink-0 items-center gap-1 text-xl font-black tabular-nums">
                    <Link
                      href={leaveDetailsHref()}
                      aria-label="Xem tất cả đơn nghỉ phép trong kỳ"
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline sm:min-h-8 sm:min-w-8 ${numberTone(totalLeaveEmployees, "text-emerald-800")}`}
                    >
                      {formatNumber(totalLeaveEmployees)}
                    </Link>
                    <span className="font-normal text-slate-300">/</span>
                    <Link
                      href={outOfficeDetailsHref(outOfficeDetailStatus)}
                      aria-label="Xem tất cả đơn ra ngoài trong kỳ"
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline sm:min-h-8 sm:min-w-8 ${numberTone(totalOutOfficeEmployees, "text-blue-700")}`}
                    >
                      {formatNumber(totalOutOfficeEmployees)}
                    </Link>
                    <span className="ml-1 text-sm font-semibold text-slate-500">
                      người
                    </span>
                  </span>
                </div>
                <p className="-mt-1 text-right text-xs tabular-nums text-slate-500">
                  {formatNumber(leaveRequestsOf(scopeReport.totals))} đơn nghỉ
                  phép ·{" "}
                  {formatNumber(outOfficeRequestsOf(scopeReport.totals))} đơn
                  ra ngoài
                </p>
              </div>
            </div>
          )}
          <p className="mt-5 text-xs text-slate-400">
            {statusFilters.leaveStatus === "ALL" &&
            statusFilters.outOfficeStatus === "ALL"
              ? "Số to: số người có đơn đã duyệt trong kỳ (bấm để xem đơn). Dòng nhỏ: tổng số đơn — một người có thể có nhiều đơn."
              : "Số to: số người có đơn theo trạng thái đã chọn (bấm để xem đơn). Dòng nhỏ: tổng số đơn — một người có thể có nhiều đơn."}
          </p>
        </section>
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
        <section
          className={`rounded-2xl border bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6 xl:col-span-7 ${
            report.longLeaveCount > 0
              ? "border-amber-200/80 border-t-4 border-t-amber-500"
              : "border-slate-200/80"
          }`}
        >
          <div className="mb-4 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
                Đơn nghỉ trên 2 ngày
              </h2>
              <p className="mt-2 flex flex-wrap items-baseline gap-x-2 leading-none">
                <span
                  className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(report.longLeaveCount, "text-amber-700")}`}
                >
                  {formatNumber(report.longLeaveCount)}
                </span>
                <span className="text-sm font-semibold text-slate-500">
                  đơn · ngày làm việc
                </span>
              </p>
            </div>
            <Link
              href={longLeaveDetailsHref()}
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-semibold text-emerald-800 hover:underline"
            >
              Xem danh sách <CalendarDays className="h-4 w-4 text-amber-600" />
            </Link>
          </div>
          {report.longLeaveRequests.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Chưa có đơn phù hợp trong kỳ.
            </p>
          ) : (
            <>
            {/* Mobile: dạng thẻ */}
            <ul className="divide-y divide-slate-100 md:hidden">
              {report.longLeaveRequests.map((item) => (
                <li key={item.id} className="py-3">
                  <Link
                    href={leaveRequestDetailsHref(item.id)}
                    className="flex items-start justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-slate-800">
                        {item.employeeName}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {item.departmentName}
                      </p>
                      <p className="mt-1 whitespace-nowrap text-xs tabular-nums text-slate-600">
                        {formatIsoDateRangeVN(item.startDate, item.endDate, " – ")}
                      </p>
                    </div>
                    <p className="shrink-0 whitespace-nowrap text-right text-base font-black tabular-nums text-slate-900">
                      {formatNumber(item.durationDays, 1)} ngày
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-3 py-2.5">Nhân viên</th>
                    <th className="px-3 py-2.5">Phòng ban</th>
                    <th className="px-3 py-2.5">Khoảng nghỉ</th>
                    <th className="px-3 py-2.5 text-right">Ngày</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {report.longLeaveRequests.map((item) => (
                    <tr key={item.id}>
                      <td className="px-3 py-3 font-semibold text-slate-800">
                        <Link href={leaveRequestDetailsHref(item.id)} className="hover:underline">
                          {item.employeeName}
                        </Link>
                      </td>
                      <td className="px-3 py-3 text-slate-500">
                        {item.departmentName}
                      </td>
                      <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-600">
                        {formatIsoDateRangeVN(item.startDate, item.endDate, " – ")}
                      </td>
                      <td className="px-3 py-3 text-right text-base font-black tabular-nums text-slate-900">
                        {formatNumber(item.durationDays, 1)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            </>
          )}
          <p className="mt-4 text-xs text-slate-400">
            {statusFilters.leaveStatus === "ALL"
              ? "Chỉ tính các đơn nghỉ phép đã được duyệt."
              : "Đơn nghỉ phép có trạng thái đã chọn."}
          </p>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 xl:col-span-5">
          <div className="mb-4 flex items-center gap-2">
            <UsersRound className="h-4 w-4 text-emerald-700" />
            <div>
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
                Nghỉ nhiều nhất
              </h2>
              <p className="mt-1 text-[13px] text-slate-500">
                {statusFilters.leaveStatus === "ALL"
                  ? "Xếp theo tổng ngày nghỉ đã duyệt trong kỳ."
                  : "Xếp theo tổng ngày nghỉ có trạng thái đã chọn."}
              </p>
            </div>
          </div>
          {report.topLeaveEmployees.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-400">
              Chưa có dữ liệu trong kỳ.
            </p>
          ) : (
            <div className="space-y-1">
              <div className="grid grid-cols-[1.3rem_minmax(0,1fr)_3.5rem_2.5rem] gap-2 rounded-lg bg-slate-50 px-2 py-2 text-xs uppercase text-slate-500">
                <span>#</span>
                <span>Nhân viên</span>
                <span className="text-right">Ngày</span>
                <span className="text-right">Đơn</span>
              </div>
              {report.topLeaveEmployees.map((item, index) => (
                <Link
                  key={item.employeeId}
                  href={leaveDetailsHref(
                    reportFrom,
                    reportTo,
                    item.employeeId,
                  )}
                  className="grid grid-cols-[1.3rem_minmax(0,1fr)_3.5rem_2.5rem] items-center gap-2 border-b border-slate-100 px-2 py-3 text-sm hover:bg-emerald-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500"
                >
                  <span className="text-slate-400">{index + 1}</span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-slate-800">
                      {item.employeeName}
                    </span>
                    <span className="block truncate text-xs text-slate-500">
                      {item.departmentName}
                    </span>
                  </span>
                  <span className="text-right text-base font-black tabular-nums text-slate-900">
                    {formatNumber(item.leaveDays, 1)}
                  </span>
                  <span className="text-right text-base font-semibold tabular-nums text-slate-600">
                    {formatNumber(item.leaveRequests)}
                  </span>
                </Link>
              ))}
            </div>
          )}
          {report.topLeaveEmployeeTotal > report.topLeaveEmployees.length && (
            <div className="mt-3 flex flex-col items-center justify-between gap-2 border-t border-slate-100 pt-3 sm:flex-row">
              <p className="text-xs text-slate-500">
                Đang hiện {formatNumber(report.topLeaveEmployees.length)}/
                {formatNumber(report.topLeaveEmployeeTotal)} người
              </p>
              <Link
                href={buildLeaveRankingHref({
                  leaveStatus: statusFilters.leaveStatus,
                  fromDate: reportFrom,
                  toDate: reportTo,
                })}
                className="w-full rounded-lg border border-emerald-200 px-4 py-2 text-center text-sm font-semibold text-emerald-700 transition hover:bg-emerald-50 sm:w-auto"
              >
                Xem tất cả ({formatNumber(report.topLeaveEmployeeTotal)})
              </Link>
            </div>
          )}
        </section>
      </div>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6">
        <div className="mb-4 flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-center gap-2">
            <Clock3 className="h-5 w-5 text-rose-600" />
            <div>
              <h2 className="text-base font-bold uppercase tracking-wide text-slate-800">
                Theo dõi đơn ra ngoài
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Giờ về là giờ Kế toán ghi nhận hoặc giờ chụp ảnh Timemark. Về
                sau 18:00 không tính về muộn mà tính tăng ca.
              </p>
            </div>
          </div>
          <div className="grid w-full grid-cols-3 gap-2 text-center sm:flex sm:w-auto sm:flex-wrap sm:text-right">
          <Link
            href={outOfficeDetailsHref(
              statusFilters.outOfficeStatus === "ALL"
                ? "ALL"
                : outOfficeDetailStatus,
            )}
            className="rounded-lg px-2 py-1 transition sm:min-w-24 hover:bg-slate-50"
          >
              <p
                className={`text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(scopeReport.totals.outOfficeTotal, "text-blue-700")}`}
              >
                {formatNumber(scopeReport.totals.outOfficeTotal)}
              </p>
              <p className="mt-1.5 text-[13px] text-slate-500">đơn ra ngoài</p>
          </Link>
          <Link
            href={outOfficeDetailsHref(
              completedOutOfficeDetailStatus,
              false,
              true,
            )}
            className="rounded-lg px-2 py-1 transition sm:min-w-24 hover:bg-emerald-50"
          >
              <p
                className={`text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(report.actualTracking.completedCount, "text-emerald-700")}`}
              >
                {formatNumber(report.actualTracking.completedCount)}
              </p>
              <p className="mt-1.5 text-[13px] text-slate-500">đã xác nhận về</p>
          </Link>
          <Link
            href={outOfficeDetailsHref(completedOutOfficeDetailStatus, true)}
            className={`rounded-xl px-2.5 py-1.5 transition sm:min-w-24 ${
              report.lateOutOfficeReturns > 0
                ? "border border-rose-200/80 bg-rose-500/5 hover:bg-rose-50"
                : "hover:bg-rose-50"
            }`}
          >
              <p
                className={`text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(report.lateOutOfficeReturns, "text-rose-700")}`}
              >
                {formatNumber(report.lateOutOfficeReturns)}
              </p>
              <p className="mt-1.5 text-[13px] text-slate-500">về muộn</p>
          </Link>
          <Link
            href={outOfficeDetailsHref(
              completedOutOfficeDetailStatus,
              false,
              true,
              reportFrom,
              reportTo,
              undefined,
              undefined,
              true,
            )}
            className="rounded-lg px-2 py-1 transition sm:min-w-24 hover:bg-indigo-50"
          >
              <p
                className={`text-3xl font-black leading-none tabular-nums tracking-tight ${numberTone(report.actualTracking.overtimeMinutes, "text-indigo-700")}`}
              >
                {report.actualTracking.overtimeMinutes
                  ? formatMinutesVN(report.actualTracking.overtimeMinutes)
                  : "0"}
              </p>
              <p className="mt-1.5 text-[13px] text-slate-500">
                tăng ca ({formatNumber(report.actualTracking.overtimeCount)} đơn)
              </p>
              {report.actualTracking.returnWarningCount > 0 && (
                <p className="mt-0.5 text-[11px] font-semibold text-amber-700">
                  {formatNumber(report.actualTracking.returnWarningCount)} đơn ảnh cần xem lại giờ
                </p>
              )}
          </Link>
          </div>
        </div>
        {report.lateOutOfficeDetails.length === 0 ? (
          <p className="rounded-lg bg-slate-50 p-4 text-center text-sm text-slate-500">
            Không có lượt về muộn trong kỳ.
          </p>
        ) : (
          <>
          {/* Mobile: dạng thẻ */}
          <ul className="divide-y divide-slate-100 md:hidden">
            {report.lateOutOfficeDetails.map((item) => (
              <li key={item.id} className="py-3">
                <Link
                  href={outOfficeRequestDetailsHref(item.id)}
                  className="flex items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-slate-800">
                      {item.employeeName}
                    </p>
                    <p className="text-xs text-slate-500">
                      {item.departmentName} · {formatIsoDateVN(item.requestDate)}
                    </p>
                    <p className="mt-1 text-xs tabular-nums text-slate-600">
                      Hẹn {item.scheduledEndTime} · Ghi nhận {formatIsoDateVN(item.actualReturnAt)}
                    </p>
                  </div>
                  <p className="shrink-0 whitespace-nowrap text-right text-sm font-black tabular-nums text-rose-700">
                    {formatMinutesVN(item.delayMinutes)}
                  </p>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2.5">Nhân viên</th>
                  <th className="px-3 py-2.5">
                    <span className="xl:hidden">Ngày / giờ hẹn</span>
                    <span className="hidden xl:inline">Ngày</span>
                  </th>
                  <th className="hidden px-3 py-2.5 xl:table-cell">Khung giờ đăng ký</th>
                  <th className="hidden px-3 py-2.5 xl:table-cell">Giờ ra thực tế</th>
                  <th className="px-3 py-2.5">
                    <span className="xl:hidden">Giờ ghi nhận</span>
                    <span className="hidden xl:inline">Giờ ghi nhận về</span>
                  </th>
                  <th className="hidden px-3 py-2.5 xl:table-cell">Lý do</th>
                  <th className="px-3 py-2.5 text-right">Trễ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.lateOutOfficeDetails.map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-3">
                      <Link
                        href={outOfficeRequestDetailsHref(item.id)}
                        className="font-semibold text-slate-800 hover:underline"
                      >
                        {item.employeeName}
                      </Link>
                      <p className="text-xs text-slate-500">
                        {item.departmentName}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-600">
                      <p>{formatIsoDateVN(item.requestDate)}</p>
                      <p className="text-xs text-slate-500 xl:hidden">
                        Hẹn {item.scheduledEndTime}
                      </p>
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums text-slate-600 xl:table-cell">
                      {item.scheduledStartTime}–{item.scheduledEndTime}
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-3 tabular-nums text-slate-600 xl:table-cell">
                      {formatIsoDateVN(item.actualDepartureAt) || "—"}
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 tabular-nums text-slate-600">
                      {formatIsoDateVN(item.actualReturnAt)}
                    </td>
                    <td
                      className="hidden px-3 py-3 text-slate-600 xl:table-cell"
                      title={item.reason || ""}
                    >
                      <div className="max-w-[16rem] break-words line-clamp-2">
                        {item.reason || "—"}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-right font-black tabular-nums text-rose-700">
                      {formatMinutesVN(item.delayMinutes)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {report.lateOutOfficeReturns > report.lateOutOfficeDetails.length && (
            <div className="mt-3 flex flex-col items-center justify-between gap-2 border-t border-slate-100 pt-3 sm:flex-row">
              <p className="text-xs text-slate-500">
                Đang hiện {formatNumber(report.lateOutOfficeDetails.length)}/
                {formatNumber(report.lateOutOfficeReturns)} lượt về muộn gần
                nhất
              </p>
              <Link
                href={outOfficeDetailsHref(completedOutOfficeDetailStatus, true)}
                className="w-full rounded-lg border border-rose-200 px-4 py-2 text-center text-sm font-semibold text-rose-700 transition hover:bg-rose-50 sm:w-auto"
              >
                Xem tất cả ({formatNumber(report.lateOutOfficeReturns)})
              </Link>
            </div>
          )}
          </>
        )}
      </section>
    </div>
  );
}
