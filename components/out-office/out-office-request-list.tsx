import Link from "next/link";
import { ArrowRight, Briefcase, Calendar, Clock } from "lucide-react";
import ClickableRequestRow from "@/components/requests/clickable-request-row";
import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import QuickReviewButtons from "@/components/requests/quick-review-buttons";
import StatusBadge from "@/components/shared/status-badge";
import { formatIsoDateVN } from "@/lib/date-time";
import type { OutOfficeDetail } from "@/lib/out-office/queries";
import { outOfficeStatusDisplay } from "@/lib/requests/status-display";
import type { SafeUser } from "@/lib/types/user";

type Props = {
  requests: OutOfficeDetail[];
  viewer: SafeUser;
  /** Danh sách theo phạm vi: hiện nhân viên của từng đơn. */
  showEmployee: boolean;
  canQuickApprove: (request: OutOfficeDetail) => boolean;
};

/** Danh sách đơn ra ngoài: thẻ trên màn hình hẹp, bảng trên màn hình rộng. */
export default function OutOfficeRequestList(props: Props) {
  return (
    <>
      <RequestCards {...props} />
      <RequestTable {...props} />
    </>
  );
}

// Bảng của phòng ban/công ty có nhiều cột và nút duyệt: dưới 1360px dùng thẻ (máy tính bảng hai cột)
// để không cột nào bị cột Thao tác che.
function RequestCards({ requests, showEmployee, canQuickApprove }: Props) {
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
                  <p className="font-bold text-slate-900"><EmployeeRequestsLink kind="out-office" employeeId={r.employee_id} name={r.employee_name} enabled /></p>
                  <p className="text-xs font-medium text-slate-500">
                    {r.department_name || "—"}
                  </p>
                </div>
              )}
              <p className="flex flex-wrap items-center gap-x-1.5 text-sm font-semibold text-slate-900">
                <Calendar className="w-3.5 h-3.5 shrink-0 text-brand" />
                <span>{formatIsoDateVN(r.request_date)}</span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap font-medium text-slate-800">
                  <Clock className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  {r.start_time} - {r.end_time}
                </span>
              </p>
            </div>
            <div className="flex max-w-[10rem] shrink-0 flex-col items-end gap-1">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-500">
                {r.request_kind === "LATE_ARRIVAL" ? "Đi muộn" : r.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : "Ra ngoài"}
              </span>
              <StatusBadge {...outOfficeStatusDisplay(r.status, r.request_kind)} wrap />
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
          <div className="mt-auto flex flex-wrap items-center justify-end gap-2 pt-3">
            {canQuickApprove(r) && (
              <QuickReviewButtons requestType="OUT_OFFICE" requestId={r.id} employeeName={r.employee_name} />
            )}
            <Link
              href={`/out-office/${r.id}`}
              className="inline-flex min-h-11 items-center rounded-lg bg-emerald-50 px-4 text-sm font-bold text-brand transition-all hover:bg-brand hover:text-white"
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
                label={`Mở chi tiết đơn ra ngoài của ${r.employee_name || viewer.full_name}`}
                className="group hover:bg-slate-50/80 transition-colors"
              >
                {showEmployee && (
                  <td className="px-3 py-4 font-bold text-slate-900 whitespace-nowrap">
                    <EmployeeRequestsLink
                      kind="out-office"
                      employeeId={r.employee_id}
                      name={r.employee_name}
                      enabled
                    />
                    <p className="mt-1 text-xs font-medium text-slate-500">
                      {r.department_name || "—"}
                    </p>
                  </td>
                )}
                <td className="px-3 py-4 font-semibold text-slate-900 whitespace-nowrap">
                  <div className="flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 text-brand" />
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
                  <StatusBadge {...outOfficeStatusDisplay(r.status, r.request_kind)} />
                </td>
                <td className="px-3 py-4 text-right whitespace-nowrap sticky right-0 z-10 bg-white shadow-[-8px_0_8px_-8px_rgba(15,23,42,0.25)] group-hover:bg-slate-50">
                  <div className="flex items-center justify-end gap-2">
                    {canQuickApprove(r) && (
                      <QuickReviewButtons requestType="OUT_OFFICE" requestId={r.id} employeeName={r.employee_name} />
                    )}
                    <Link
                      href={`/out-office/${r.id}`}
                      className="inline-flex min-h-11 mouse:min-h-0 items-center px-3 py-1.5 rounded-lg text-xs font-bold text-brand bg-emerald-50 hover:bg-brand hover:text-white transition-all"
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
