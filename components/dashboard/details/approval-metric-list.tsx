import Link from "next/link";
import EmptyState from "@/components/shared/empty-state";
import type { ApprovalMetricDetail } from "@/lib/dashboard/queries";
import { formatIsoDateVN } from "@/lib/date-time";

const actionLabels: Record<string, string> = {
  APPROVED_LEAD: "Duyệt cấp 1",
  APPROVED_DIRECTOR: "Duyệt cấp 2",
  APPROVED_ADMIN: "Quản trị hệ thống duyệt",
  REJECTED: "Từ chối",
};

/** Các lần duyệt / từ chối dùng để tính thời gian duyệt trên Tổng quan. */
export default function ApprovalMetricList({ rows }: { rows: ApprovalMetricDetail[] }) {
  return (
    <>
      <ul className="divide-y divide-slate-100 md:hidden">
        {rows.map((row) => (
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
        {rows.length === 0 && <li><EmptyState variant="inline" title="Chưa có lịch sử xử lý trong kỳ và phạm vi này." /></li>}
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
            {rows.map((row) => (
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
              <tr><td colSpan={6}><EmptyState variant="inline" title="Chưa có lịch sử xử lý trong kỳ và phạm vi này." /></td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
