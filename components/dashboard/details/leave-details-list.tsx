import Link from "next/link";
import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import EmptyState from "@/components/shared/empty-state";
import StatusBadge from "@/components/shared/status-badge";
import { formatIsoDateRangeVN } from "@/lib/date-time";
import type { LeaveRequestDetail } from "@/lib/leave/queries";
import { leaveStatusDisplay } from "@/lib/requests/status-display";

/** Đơn nghỉ phép đứng sau một con số trên Tổng quan. */
export default function LeaveDetailsList({
  requests,
  showEmployee,
  linkEmployee,
}: {
  requests: LeaveRequestDetail[];
  /** Danh sách nhiều người: hiện nhân viên của từng đơn. */
  showEmployee: boolean;
  /** Tên nhân viên bấm được để mở mọi đơn của người đó. */
  linkEmployee: boolean;
}) {
  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        {requests.map((row) => (
          <li key={row.id}>
            <Link href={`/leave/${row.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50">
              <div className="min-w-0">
                {showEmployee && <p className="truncate font-semibold text-slate-900">{row.employee_name}</p>}
                {showEmployee && <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"}</p>}
                <p className="mt-1 text-sm text-slate-800"><span className="whitespace-nowrap">{formatIsoDateRangeVN(row.start_date, row.end_date)}</span> <span className="whitespace-nowrap text-slate-500">· {row.duration_days} ngày</span></p>
                <p className="mt-0.5 truncate text-xs text-slate-500">{row.reason || "—"}</p>
              </div>
              <div className="shrink-0"><StatusBadge {...leaveStatusDisplay(row.status)} /></div>
            </Link>
          </li>
        ))}
        {requests.length === 0 && <li><EmptyState variant="inline" title="Không có đơn phù hợp với thống kê này." /></li>}
      </ul>
      <div className="hidden overflow-x-auto md:block">
        <table className="min-w-full text-left text-sm">
          <thead className="bg-slate-50 text-xs font-bold uppercase text-slate-600">
            <tr>
              {showEmployee && <th className="px-4 py-3">Nhân viên</th>}
              <th className="px-4 py-3">Thời gian nghỉ</th>
              <th className="hidden px-4 py-3 xl:table-cell">Lý do</th>
              <th className="px-4 py-3">Trạng thái</th>
              <th className="px-4 py-3">Chi tiết</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {requests.map((row) => (
              <tr key={row.id} className="hover:bg-slate-50">
                {showEmployee && (
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900"><EmployeeRequestsLink kind="leave" employeeId={row.employee_id} name={row.employee_name} enabled={linkEmployee} /></p>
                    <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"}</p>
                  </td>
                )}
                <td className="whitespace-nowrap px-4 py-3">
                  <p>{formatIsoDateRangeVN(row.start_date, row.end_date)}</p>
                  <p className="text-xs text-slate-500">{row.duration_days} ngày</p>
                </td>
                <td className="hidden px-4 py-3 xl:table-cell" title={row.reason || ""}><div className="min-w-[10rem] max-w-[18rem] whitespace-normal break-words line-clamp-2">{row.reason || "—"}</div></td>
                <td className="px-4 py-3"><StatusBadge {...leaveStatusDisplay(row.status)} /></td>
                <td className="whitespace-nowrap px-4 py-3"><Link href={`/leave/${row.id}`} className="font-semibold text-emerald-800 hover:underline">Mở đơn →</Link></td>
              </tr>
            ))}
            {requests.length === 0 && <tr><td colSpan={100}><EmptyState variant="inline" title="Không có đơn phù hợp với thống kê này." /></td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
