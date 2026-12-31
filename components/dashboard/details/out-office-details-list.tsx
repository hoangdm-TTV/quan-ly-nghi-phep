import Link from "next/link";
import OutOfficeRequestPreview from "@/components/out-office/request-preview-dialog";
import TimeDeviationBadge, { OvertimeBadges } from "@/components/out-office/time-deviation-badge";
import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import EmptyState from "@/components/shared/empty-state";
import StatusBadge from "@/components/shared/status-badge";
import { formatIsoDateVN } from "@/lib/date-time";
import type { OutOfficeDetail } from "@/lib/out-office/queries";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import { outOfficeStatusDisplay } from "@/lib/requests/status-display";

const formatActualDuration = (minutes: number | null | undefined) =>
  minutes === null || minutes === undefined ? "—" : formatMinutesVN(minutes);

const delayText = (minutes: number | null | undefined) =>
  minutes != null && minutes > 0 ? formatMinutesVN(minutes) : "—";

/** Đơn ra ngoài đứng sau một con số trên Tổng quan; mỗi loại thống kê có thêm cột riêng. */
export default function OutOfficeDetailsList({
  requests,
  showEmployee,
  linkEmployee,
  lateReturn,
  lateEarlyOnly,
  actualTracking,
}: {
  requests: OutOfficeDetail[];
  /** Danh sách nhiều người: hiện nhân viên của từng đơn. */
  showEmployee: boolean;
  /** Tên nhân viên bấm được để mở mọi đơn của người đó. */
  linkEmployee: boolean;
  lateReturn: boolean;
  lateEarlyOnly: boolean;
  actualTracking: boolean;
}) {
  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        {requests.map((row) => (
          <li key={row.id}>
            <Link href={`/out-office/${row.id}`} className="flex items-start justify-between gap-3 px-4 py-3 hover:bg-slate-50">
              <div className="min-w-0">
                {showEmployee && <p className="truncate font-semibold text-slate-900">{row.employee_name}</p>}
                {showEmployee && <p className="text-xs text-slate-500">{row.department_name || "Chưa phân bổ"}</p>}
                <p className="mt-1 text-sm text-slate-800">{lateEarlyOnly && <span className="font-semibold">{row.request_kind === "LATE_ARRIVAL" ? "Đi muộn" : "Về sớm"} · </span>}<span className="whitespace-nowrap">{formatIsoDateVN(row.request_date)}</span> <span className="whitespace-nowrap text-slate-500">· {row.start_time}–{row.end_time}</span></p>
                {(lateReturn || actualTracking) && <p className="text-xs text-slate-600">Giờ về: {formatIsoDateVN(row.effective_return_at || row.actual_return_at) || "—"}</p>}
                {lateReturn && <p className="text-xs font-bold text-rose-700">Trễ {delayText(row.return_delta_minutes)}</p>}
                {actualTracking && <div className="mt-1 flex flex-wrap gap-1"><TimeDeviationBadge prefix="Ra" minutes={row.departure_delta_minutes} /><TimeDeviationBadge prefix="Về" minutes={row.return_delta_minutes} /><OvertimeBadges returnDeltaMinutes={row.return_delta_minutes} countedLate={row.return_counted_late} overtimeMinutes={row.overtime_minutes} overtimeCap={row.overtime_cap_minutes} /></div>}
                {actualTracking && <p className="text-xs font-semibold text-slate-700">Kế toán chốt: {formatActualDuration(row.actual_duration_minutes)}</p>}
                <p className="mt-0.5 truncate text-xs text-slate-500">{row.reason || "—"}</p>
              </div>
              <div className="max-w-[7rem] shrink-0"><StatusBadge {...outOfficeStatusDisplay(row.status)} wrap /></div>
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
                {showEmployee && (
                  <td className="px-4 py-3">
                    <p className="font-semibold text-slate-900"><EmployeeRequestsLink kind="out-office" employeeId={row.employee_id} name={row.employee_name} enabled={linkEmployee} /></p>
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
                <td className="px-4 py-3"><StatusBadge {...outOfficeStatusDisplay(row.status)} /></td>
                <td className="whitespace-nowrap px-4 py-3"><Link href={`/out-office/${row.id}`} className="font-semibold text-emerald-800 hover:underline">Mở đơn →</Link></td>
              </tr>
            ))}
            {requests.length === 0 && <tr><td colSpan={100}><EmptyState variant="inline" title="Không có đơn phù hợp với thống kê này." /></td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
