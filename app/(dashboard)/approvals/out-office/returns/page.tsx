import { requireAuth } from "@/lib/auth/permissions";
import { canConfirmOutOfficeReturns } from "@/lib/auth/roles";
import {
  getPendingOutOfficeReturnConfirmationCount,
  getPendingOutOfficeReturnConfirmations,
} from "@/lib/out-office/queries";
import OutOfficeStatusBadge from "@/components/out-office/out-office-status-badge";
import ReturnConfirmationActions from "@/components/out-office/return-confirmation-actions";
import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, Clock } from "lucide-react";

export const metadata = {
  title: "Xác nhận nhân viên đã về | Tri Thức Việt",
};

export default async function OutOfficeReturnConfirmationsPage({
  searchParams,
}: {
  searchParams?: { page?: string };
}) {
  const user = await requireAuth();
  if (!canConfirmOutOfficeReturns(user.role)) redirect("/");

  const pageSize = 25;
  const pageNumber = Math.max(
    1,
    Math.min(100000, Number(searchParams?.page) || 1),
  );
  const [requests, total] = await Promise.all([
    getPendingOutOfficeReturnConfirmations(user, {
      limit: pageSize,
      offset: (pageNumber - 1) * pageSize,
    }),
    getPendingOutOfficeReturnConfirmationCount(user),
  ]);
  const hasNextPage = requests.length > pageSize;
  const pendingRequests = requests.slice(0, pageSize);

  return (
    <div className="space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-xl font-black text-slate-900 sm:text-2xl">
              Giấy ra ngoài chờ xác nhận
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Xác nhận khi nhân viên đã quay lại làm việc. Có thể thêm ghi chú
              tùy chọn.
            </p>
          </div>
          <span className="rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">
            {total} đơn chờ xác nhận
          </span>
        </div>
      </header>

      {pendingRequests.length === 0 ? (
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-12 text-center shadow-xs">
          <Clock className="mx-auto h-8 w-8 text-slate-400" />
          <h2 className="text-base font-bold text-slate-800">
            Không có giấy ra ngoài chờ xác nhận
          </h2>
        </section>
      ) : (
        <section className="space-y-4">
          {pendingRequests.map((request) => (
            <article
              key={request.id}
              className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="font-bold text-slate-900">
                    {request.employee_name}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    {request.department_name || "Chưa phân bổ"}
                    {request.team_name ? ` · ${request.team_name}` : ""}
                  </p>
                </div>
                <OutOfficeStatusBadge status={request.status} requestKind={request.request_kind} />
              </div>

              <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-xs sm:grid-cols-3">
                <p>
                  <span className="block font-semibold text-slate-500">
                    Ngày ra ngoài
                  </span>
                  <span className="font-bold text-slate-900">
                    {request.request_date}
                  </span>
                </p>
                <p>
                  <span className="block font-semibold text-slate-500">
                    Khung giờ
                  </span>
                  <span className="font-bold text-slate-900">
                    {request.start_time}–{request.end_time}
                  </span>
                </p>
                <p>
                  <span className="block font-semibold text-slate-500">
                    Mục đích
                  </span>
                  <span className="font-bold text-slate-900">
                    {request.reason_type === "WORK" ? "Việc công" : "Việc riêng"}
                  </span>
                </p>
              </div>
              {request.reason && (
                <p className="text-sm text-slate-700">
                  <span className="font-semibold">Lý do: </span>
                  {request.reason}
                </p>
              )}

              <div className="flex flex-col-reverse justify-between gap-4 border-t border-slate-100 pt-4 sm:flex-row sm:items-end">
                <Link
                  href={`/out-office/${request.id}`}
                  className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 hover:underline sm:min-h-0"
                >
                  Xem chi tiết đơn
                  <ArrowRight className="ml-1 h-3.5 w-3.5" />
                </Link>
                <div className="w-full sm:max-w-md">
                  <ReturnConfirmationActions requestId={request.id} />
                </div>
              </div>
            </article>
          ))}
        </section>
      )}

      <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
        <span className="text-slate-600">
          Trang {pageNumber} · {total} đơn chờ xác nhận
        </span>
        <div className="flex gap-2">
          {pageNumber > 1 && (
            <Link
              href={`/approvals/out-office/returns?page=${pageNumber - 1}`}
              className="inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold text-slate-700 sm:h-8 sm:px-3 sm:text-xs"
            >
              Trước
            </Link>
          )}
          {hasNextPage && (
            <Link
              href={`/approvals/out-office/returns?page=${pageNumber + 1}`}
              className="inline-flex h-11 items-center rounded-lg border px-4 text-sm font-semibold text-slate-700 sm:h-8 sm:px-3 sm:text-xs"
            >
              Tiếp
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
