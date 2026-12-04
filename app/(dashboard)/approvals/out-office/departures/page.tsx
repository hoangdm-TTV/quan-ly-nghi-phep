import { requireAuth } from "@/lib/auth/permissions";
import { canConfirmOutOfficeDepartures } from "@/lib/auth/roles";
import { getPendingOutOfficeDepartureConfirmations, getPendingOutOfficeDepartureConfirmationCount } from "@/lib/out-office/queries";
import OutOfficeStatusBadge from "@/components/out-office/out-office-status-badge";
import DepartureConfirmationActions from "@/components/out-office/departure-confirmation-actions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, ArrowRight } from "lucide-react";

export const metadata = { title: "Xác nhận nhân viên bắt đầu ra | Tri Thức Việt" };

export default async function OutOfficeDepartureConfirmationsPage({ searchParams }: { searchParams?: { page?: string } }) {
  const user = await requireAuth();
  if (!canConfirmOutOfficeDepartures(user.role)) redirect("/");
  const pageSize = 25;
  const page = Math.max(1, Math.min(100000, Number(searchParams?.page) || 1));
  const [rows, total] = await Promise.all([
    getPendingOutOfficeDepartureConfirmations(user, { limit: pageSize, offset: (page - 1) * pageSize }),
    getPendingOutOfficeDepartureConfirmationCount(user),
  ]);
  const hasNext = rows.length > pageSize;
  const requests = rows.slice(0, pageSize);
  return <div className="space-y-6">
    <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-black text-slate-900 sm:text-2xl">Đơn ra ngoài chờ Bảo vệ xác nhận</h1>
          <p className="mt-1 text-sm text-slate-500">Xác nhận vào thời điểm nhân viên thực tế bắt đầu ra ngoài; hệ thống tự ghi nhận giờ và người xác nhận.</p></div>
        <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{total} đơn chờ xác nhận</span>
      </div>
    </header>
    {!requests.length ? <section className="rounded-2xl border border-slate-200 bg-white p-12 text-center"><Clock className="mx-auto h-8 w-8 text-slate-400"/><h2 className="mt-3 font-bold text-slate-800">Không có đơn chờ xác nhận</h2></section> :
      <section className="space-y-4">{requests.map((request) => <article key={request.id} className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><h2 className="font-bold text-slate-900">{request.employee_name}</h2><p className="mt-1 text-xs text-slate-500">{request.department_name || "Chưa phân bổ"}{request.team_name ? ` · ${request.team_name}` : ""}</p><p className="mt-1 text-xs font-bold text-emerald-800">{request.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : "Ra ngoài"}</p></div><OutOfficeStatusBadge status={request.status} requestKind={request.request_kind}/></div>
        <div className={`grid gap-3 rounded-xl bg-slate-50 p-4 text-xs ${request.request_kind === "OUTING" ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          <p><span className="block font-semibold text-slate-500">Ngày áp dụng</span><b>{request.request_date}</b></p>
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
    <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs"><span>Trang {page} · {total} đơn chờ xác nhận</span><div className="flex gap-2">{page > 1 && <Link className="rounded border px-3 py-2" href={`/approvals/out-office/departures?page=${page-1}`}>Trước</Link>}{hasNext && <Link className="rounded border px-3 py-2" href={`/approvals/out-office/departures?page=${page+1}`}>Tiếp</Link>}</div></div>
  </div>;
}
