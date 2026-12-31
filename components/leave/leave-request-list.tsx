import Link from "next/link";
import { ArrowRight, Calendar } from "lucide-react";
import LeaveDocumentDialog from "@/components/leave/leave-document-dialog";
import ClickableRequestRow from "@/components/requests/clickable-request-row";
import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import QuickReviewButtons from "@/components/requests/quick-review-buttons";
import StatusBadge from "@/components/shared/status-badge";
import { formatIsoDateRangeVN } from "@/lib/date-time";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import type { LeaveRequestDetail } from "@/lib/leave/queries";
import { leaveStatusDisplay } from "@/lib/requests/status-display";
import type { SafeUser } from "@/lib/types/user";

type Props = {
  requests: LeaveRequestDetail[];
  viewer: SafeUser;
  /** Danh sách theo phạm vi: hiện nhân viên của từng đơn. */
  showEmployee: boolean;
  canQuickApprove: (request: LeaveRequestDetail) => boolean;
};

/** Danh sách đơn nghỉ phép: thẻ trên màn hình hẹp, bảng trên màn hình rộng. */
export default function LeaveRequestList(props: Props) {
  return (
    <>
      <RequestCards {...props} />
      <RequestTable {...props} />
    </>
  );
}

// Bảng của phòng ban/công ty có nhiều cột và nút duyệt: dưới 1360px dùng thẻ (máy tính bảng hai cột)
// để không cột nào bị cột Thao tác che.
function RequestCards({ requests, viewer, showEmployee, canQuickApprove }: Props) {
  const cardListClass = showEmployee ? "md:grid-cols-2 min-[1360px]:hidden" : "md:hidden";
  return (
    <ul className={`grid grid-cols-1 gap-3 ${cardListClass}`}>
      {requests.map((r) => (
        <li
          key={r.id}
          className="flex min-w-0 flex-col rounded-2xl border border-slate-200/90 bg-white p-4 shadow-xs"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 space-y-1">
              {showEmployee && (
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
            {r.status === "WAITING_FOR_DOC" && r.employee_id === viewer.id && (
              <LeaveDocumentDialog requestId={r.id} />
            )}
            {canQuickApprove(r) && (
              <QuickReviewButtons requestType="LEAVE" requestId={r.id} employeeName={r.employee_name} />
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
  );
}

function RequestTable({ requests, viewer, showEmployee, canQuickApprove }: Props) {
  const tableClass = showEmployee ? "min-[1360px]:block" : "md:block";
  return (
    <div className={`hidden ${tableClass} bg-white rounded-2xl border border-slate-200/90 shadow-xs overflow-hidden`}>
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-slate-200 text-left text-xs sm:text-sm">
          <thead className="bg-slate-50/90 text-slate-700 font-bold uppercase text-[11px] tracking-wider">
            <tr>
              {showEmployee && (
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
                label={`Mở chi tiết đơn nghỉ phép của ${r.employee_name || viewer.full_name}`}
                className="group hover:bg-slate-50/80 transition-colors"
              >
                {showEmployee && (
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
                      r.employee_id === viewer.id && (
                        <LeaveDocumentDialog requestId={r.id} />
                      )}
                    {canQuickApprove(r) && (
                      <QuickReviewButtons requestType="LEAVE" requestId={r.id} employeeName={r.employee_name} />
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
  );
}
