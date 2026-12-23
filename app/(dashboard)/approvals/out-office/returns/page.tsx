import { isUuid } from "@/lib/validation/uuid";
import QueueEmployeeFilter from "@/components/requests/queue-employee-filter";
import EmployeeRequestsLink, {
  uniqueEmployees,
} from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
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
import SimplePagination from "@/components/shared/simple-pagination";
import { ConfirmationQueueHeader } from "@/components/requests/queue-page-header";
import { formatIsoDateVN } from "@/lib/date-time";

export const metadata = {
  title: "Xác nhận nhân viên đã về | Tri Thức Việt",
};

export default async function OutOfficeReturnConfirmationsPage(
  props: {
    searchParams?: Promise<{ page?: string; employeeId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canConfirmOutOfficeReturns(user)) redirect("/");

  const pageSize = 25;
  const pageNumber = Math.max(
    1,
    Math.min(100000, Number(searchParams?.page) || 1),
  );
  const employeeId = isUuid(searchParams?.employeeId)
    ? searchParams.employeeId
    : undefined;
  const canOpenEmployee = canViewRequestScope(user);
  const [requests, total, queueAll] = await Promise.all([
    getPendingOutOfficeReturnConfirmations(
      user,
      { limit: pageSize, offset: (pageNumber - 1) * pageSize },
      employeeId,
    ),
    getPendingOutOfficeReturnConfirmationCount(user),
    getPendingOutOfficeReturnConfirmations(user),
  ]);
  const hasNextPage = requests.length > pageSize;
  const pendingRequests = requests.slice(0, pageSize);

  return (
    <div className="space-y-6">
      <ConfirmationQueueHeader
        title="Giấy ra ngoài chờ xác nhận"
        description="Xác nhận khi nhân viên đã quay lại làm việc. Có thể thêm ghi chú tùy chọn."
        badge={<>{total} đơn chờ xác nhận</>}
      />

      {queueAll.length > 0 && (
        <QueueEmployeeFilter
          action="/approvals/out-office/returns"
          employeeId={employeeId}
          users={uniqueEmployees(queueAll)}
        />
      )}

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
                    <EmployeeRequestsLink
                      kind="out-office"
                      employeeId={request.employee_id}
                      name={request.employee_name}
                      enabled={canOpenEmployee}
                    />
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
                    {formatIsoDateVN(request.request_date)}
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

      <SimplePagination
        page={pageNumber}
        hasNext={hasNextPage}
        hrefFor={(p) => `/approvals/out-office/returns?${new URLSearchParams({ page: String(p), ...(employeeId ? { employeeId } : {}) }).toString()}`}
        summary={<>Trang {pageNumber} · {total} đơn chờ xác nhận</>}
      />
    </div>
  );
}
