import { isUuid } from "@/lib/validation/uuid";
import QueueEmployeeFilter from "@/components/requests/queue-employee-filter";
import EmployeeRequestsLink, {
  uniqueEmployees,
} from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import { requireAuth } from "@/lib/auth/permissions";
import { canConfirmOutOfficeDepartures } from "@/lib/auth/roles";
import { getPendingOutOfficeDepartureConfirmations, getPendingOutOfficeDepartureConfirmationCount } from "@/lib/out-office/queries";
import OutOfficeStatusBadge from "@/components/out-office/out-office-status-badge";
import DepartureConfirmationActions from "@/components/out-office/departure-confirmation-actions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, ArrowRight } from "lucide-react";
import SimplePagination from "@/components/shared/simple-pagination";
import { ConfirmationQueueHeader } from "@/components/requests/queue-page-header";
import { formatIsoDateVN } from "@/lib/date-time";

export const metadata = { title: "Xác nhận nhân viên bắt đầu ra | Tri Thức Việt" };

export default async function OutOfficeDepartureConfirmationsPage(props: { searchParams?: Promise<{ page?: string; employeeId?: string }> }) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canConfirmOutOfficeDepartures(user)) redirect("/");
  const pageSize = 25;
  const page = Math.max(1, Math.min(100000, Number(searchParams?.page) || 1));
  const employeeId = isUuid(searchParams?.employeeId) ? searchParams.employeeId : undefined;
  const canOpenEmployee = canViewRequestScope(user);
  const [rows, total, queueAll] = await Promise.all([
    getPendingOutOfficeDepartureConfirmations(user, { limit: pageSize, offset: (page - 1) * pageSize }, employeeId),
    getPendingOutOfficeDepartureConfirmationCount(user),
    getPendingOutOfficeDepartureConfirmations(user),
  ]);
  const hasNext = rows.length > pageSize;
  const requests = rows.slice(0, pageSize);
  return <div className="space-y-6">
    <ConfirmationQueueHeader
      title="Đơn ra ngoài chờ Bảo vệ xác nhận"
      description="Xác nhận vào thời điểm nhân viên thực tế bắt đầu ra ngoài; hệ thống tự ghi nhận giờ và người xác nhận."
      badge={<>{total} đơn chờ xác nhận</>}
    />
    {queueAll.length > 0 && (
      <QueueEmployeeFilter action="/approvals/out-office/departures" employeeId={employeeId} users={uniqueEmployees(queueAll)} />
    )}
    {!requests.length ? <section className="rounded-2xl border border-slate-200 bg-white p-12 text-center"><Clock className="mx-auto h-8 w-8 text-slate-400"/><h2 className="mt-3 font-bold text-slate-800">Không có đơn chờ xác nhận</h2></section> :
      <section className="space-y-4">{requests.map((request) => <article key={request.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-slate-900"><EmployeeRequestsLink kind="out-office" employeeId={request.employee_id} name={request.employee_name} enabled={canOpenEmployee} /></h2><p className="mt-1 text-xs text-slate-500">{request.department_name || "Chưa phân bổ"}{request.team_name ? ` · ${request.team_name}` : ""}</p><p className="mt-1 text-xs font-bold text-emerald-800">{request.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : "Ra ngoài"}</p></div><OutOfficeStatusBadge status={request.status} requestKind={request.request_kind}/></div>
        <div className={`grid gap-3 rounded-xl bg-slate-50 p-4 text-xs ${request.request_kind === "OUTING" ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <p><span className="block font-semibold text-slate-500">Ngày áp dụng</span><b>{formatIsoDateVN(request.request_date)}</b></p>
          <p><span className="block font-semibold text-slate-500">Khung giờ dự kiến</span><b>{request.start_time}–{request.end_time}</b></p>
          {request.request_kind === "OUTING" && (
            <p>
              <span className="block font-semibold text-slate-500">Mục đích</span>
              <b>{request.reason_type === "WORK" ? "Việc công" : "Việc riêng"}</b>
            </p>
          )}
        </div>
        {request.reason && <p className="text-sm text-slate-700"><b>Lý do: </b>{request.reason}</p>}
        <div className="flex flex-col-reverse justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-end"><Link href={`/out-office/${request.id}`} className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 hover:underline sm:min-h-0">Xem chi tiết đơn<ArrowRight className="ml-1 h-3.5 w-3.5"/></Link><DepartureConfirmationActions requestId={request.id}/></div>
      </article>)}</section>}
    <SimplePagination page={page} hasNext={hasNext} hrefFor={(p) => `/approvals/out-office/departures?${new URLSearchParams({ page: String(p), ...(employeeId ? { employeeId } : {}) }).toString()}`} summary={<>Trang {page} · {total} đơn chờ xác nhận</>} />
  </div>;
}
