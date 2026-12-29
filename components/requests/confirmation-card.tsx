import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import StatusBadge from "@/components/shared/status-badge";
import { formatIsoDateVN } from "@/lib/date-time";
import type { OutOfficeDetail } from "@/lib/out-office/queries";
import { outOfficeStatusDisplay } from "@/lib/requests/status-display";

/** Thẻ đơn trong hàng đợi của Bảo vệ (xác nhận ra) và Kế toán (xác nhận về). */
export default function ConfirmationCard({
  request,
  canOpenEmployee,
  children,
}: {
  request: OutOfficeDetail;
  canOpenEmployee: boolean;
  /** Nút xác nhận. */
  children: ReactNode;
}) {
  const facts = [
    { label: "Khung giờ", value: `${request.start_time}–${request.end_time}` },
    { label: "Ngày", value: formatIsoDateVN(request.request_date) },
    ...(request.request_kind === "OUTING"
      ? [{ label: "Mục đích", value: request.reason_type === "WORK" ? "Việc công" : "Việc riêng" }]
      : []),
  ];
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5 lg:flex lg:items-center lg:gap-6">
      <div className="min-w-0 flex-1 space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-bold text-slate-900">
              <EmployeeRequestsLink
                kind="out-office"
                employeeId={request.employee_id}
                name={request.employee_name}
                enabled={canOpenEmployee}
              />
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {request.department_name || "Chưa phân bổ"}
              {request.team_name ? ` · ${request.team_name}` : ""}
            </p>
          </div>
          <span className="shrink-0 whitespace-nowrap rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-800">
            {request.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : "Ra ngoài"}
          </span>
        </div>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 rounded-xl bg-slate-50 px-3 py-2.5">
          {facts.map((fact) => (
            <div key={fact.label}>
              <dt className="text-xs text-slate-500">{fact.label}</dt>
              <dd className="whitespace-nowrap text-sm font-bold text-slate-900">{fact.value}</dd>
            </div>
          ))}
        </dl>
        {request.reason && (
          <p className="line-clamp-2 text-sm text-slate-700">
            <span className="font-semibold">Lý do: </span>
            {request.reason}
          </p>
        )}
        <div className="hidden sm:block">
          <StatusBadge {...outOfficeStatusDisplay(request.status, request.request_kind)} />
        </div>
      </div>
      <div className="mt-3 shrink-0 lg:mt-0 lg:w-72">
        {children}
        <Link
          href={`/out-office/${request.id}`}
          className="mt-1 flex min-h-11 items-center justify-center text-xs font-semibold text-emerald-800 hover:underline mouse:min-h-8"
        >
          Xem chi tiết đơn
          <ArrowRight className="ml-1 h-3.5 w-3.5" aria-hidden />
        </Link>
      </div>
    </article>
  );
}
