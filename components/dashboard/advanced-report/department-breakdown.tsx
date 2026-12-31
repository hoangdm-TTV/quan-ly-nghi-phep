import Link from "next/link";
import type { ScopeReport } from "@/lib/dashboard/queries";
import { formatNumber } from "@/lib/date-time";
import { numberTone } from "@/components/dashboard/home/shared";
import EmptyState from "@/components/shared/empty-state";
import { buildReportLinks, type ReportFilter } from "./report-links";

/** Số người và số đơn của từng phòng ban, kèm dòng tổng. */
export default function DepartmentBreakdown({
  scopeReport,
  filter,
}: {
  scopeReport: ScopeReport;
  filter: ReportFilter;
}) {
  const { statusFilters } = filter;
  const links = buildReportLinks(filter);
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

  return (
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
        <EmptyState variant="inline" title="Chưa có dữ liệu phòng ban." />
      ) : (
        <div className="space-y-4">
          {departments.map((department) => {
            const leaveRequests = leaveRequestsOf(department);
            const outOfficeRequests = outOfficeRequestsOf(department);
            const leaveEmployees =
              leaveEmployeesForDepartment(department);
            const outOfficeEmployees =
              outOfficeEmployeesForDepartment(department);
            const leaveHref = links.leaves({
              departmentId: department.departmentId,
            });
            const outOfficeHref = links.outOffices({
              departmentId: department.departmentId,
            });
            const departmentHref =
              leaveEmployees > 0 ? leaveHref : outOfficeHref;
            return (
              <div key={department.departmentId || "unassigned"}>
                <div className="mb-1 flex items-center justify-between gap-2 text-sm">
                  <Link
                    href={departmentHref}
                    className="truncate py-3 text-slate-600 mouse:py-0 hover:text-emerald-800 hover:underline"
                  >
                    {department.departmentName}
                  </Link>
                  <span className="flex shrink-0 items-center gap-1 text-lg font-bold tabular-nums">
                    <Link
                      href={leaveHref}
                      aria-label={`Xem đơn nghỉ phép của ${department.departmentName}`}
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline mouse:min-h-8 mouse:min-w-8 ${numberTone(leaveEmployees, "text-emerald-800")}`}
                    >
                      {leaveEmployees}
                    </Link>
                    <span className="font-normal text-slate-300">/</span>
                    <Link
                      href={outOfficeHref}
                      aria-label={`Xem đơn ra ngoài của ${department.departmentName}`}
                      className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline mouse:min-h-8 mouse:min-w-8 ${numberTone(outOfficeEmployees, "text-blue-700")}`}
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
                  href={links.leaves()}
                  aria-label="Xem tất cả đơn nghỉ phép trong kỳ"
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline mouse:min-h-8 mouse:min-w-8 ${numberTone(totalLeaveEmployees, "text-emerald-800")}`}
                >
                  {formatNumber(totalLeaveEmployees)}
                </Link>
                <span className="font-normal text-slate-300">/</span>
                <Link
                  href={links.outOffices()}
                  aria-label="Xem tất cả đơn ra ngoài trong kỳ"
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center hover:underline mouse:min-h-8 mouse:min-w-8 ${numberTone(totalOutOfficeEmployees, "text-blue-700")}`}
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
  );
}
