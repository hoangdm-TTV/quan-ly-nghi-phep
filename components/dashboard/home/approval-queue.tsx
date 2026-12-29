import Link from "next/link";
import { ArrowRight, AlertCircle } from "lucide-react";
import { formatIsoDateVN, formatIsoDateRangeVN } from "@/lib/date-time";

type LeaveQueueItem = {
  id: string;
  employee_name: string;
  start_date: string;
  end_date: string;
  duration_days: number;
};

type OutOfficeQueueItem = {
  id: string;
  employee_name: string;
  request_date: string;
  start_time: string;
  end_time: string;
  request_kind?: string;
};

type QueueRow = {
  id: string;
  href: string;
  employeeName: string;
  detail: string;
  accentClass: string;
};

type QueueGroup = {
  key: string;
  queueHref: string;
  queueLabel: string;
  buttonClass: string;
  rows: QueueRow[];
};

const PREVIEW_LIMIT = 3;

function outOfficeKindLabel(kind?: string) {
  if (kind === "EARLY_DEPARTURE") return "Về sớm";
  if (kind === "LATE_ARRIVAL") return "Đi muộn";
  return "Ra ngoài";
}

function toOutOfficeRows(
  items: OutOfficeQueueItem[],
  accentClass: string,
): QueueRow[] {
  return items.slice(0, PREVIEW_LIMIT).map((r) => ({
    id: r.id,
    href: `/out-office/${r.id}`,
    employeeName: r.employee_name,
    detail: `${outOfficeKindLabel(r.request_kind)}: ${formatIsoDateVN(r.request_date)} (${r.start_time} - ${r.end_time})`,
    accentClass,
  }));
}

export default function ApprovalQueue({
  leaveRequests = [],
  outOfficeRequests = [],
  departureRequests = [],
  returnRequests = [],
}: {
  leaveRequests?: LeaveQueueItem[];
  outOfficeRequests?: OutOfficeQueueItem[];
  departureRequests?: OutOfficeQueueItem[];
  returnRequests?: OutOfficeQueueItem[];
}) {
  const groups: QueueGroup[] = [
    {
      key: "leave",
      queueHref: "/approvals/leave",
      queueLabel: "Duyệt nghỉ phép",
      buttonClass: "bg-brand hover:bg-brand-dark",
      rows: leaveRequests.slice(0, PREVIEW_LIMIT).map((r) => ({
        id: r.id,
        href: `/leave/${r.id}`,
        employeeName: r.employee_name,
        detail: `Nghỉ phép: ${formatIsoDateRangeVN(r.start_date, r.end_date)} (${r.duration_days} ngày)`,
        accentClass: "text-brand",
      })),
    },
    {
      key: "out-office",
      queueHref: "/approvals/out-office",
      queueLabel: "Duyệt ra ngoài",
      buttonClass: "bg-slate-800 hover:bg-slate-900",
      rows: toOutOfficeRows(outOfficeRequests, "text-blue-700"),
    },
    {
      key: "departures",
      queueHref: "/approvals/out-office/departures",
      queueLabel: "Xác nhận ra ngoài",
      buttonClass: "bg-amber-600 hover:bg-amber-700",
      rows: toOutOfficeRows(departureRequests, "text-amber-700"),
    },
    {
      key: "returns",
      queueHref: "/approvals/out-office/returns",
      queueLabel: "Xác nhận đã về",
      buttonClass: "bg-teal-700 hover:bg-teal-800",
      rows: toOutOfficeRows(returnRequests, "text-teal-700"),
    },
  ].filter((group) => group.rows.length > 0);

  if (groups.length === 0) return null;

  return (
    <section className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-white rounded-2xl p-4 sm:p-6 shadow-sm border border-amber-200/90 border-l-4 border-l-amber-500 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Đơn cần bạn xử lý
            </h2>
            <p className="hidden text-sm text-slate-600 sm:block">
              Đang hiển thị tối đa {PREVIEW_LIMIT} đơn mỗi loại; mở hàng đợi
              để xem toàn bộ.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {groups.map((group) => (
            <Link
              key={group.key}
              href={group.queueHref}
              className={`inline-flex min-h-11 items-center px-3 py-1.5 text-sm mouse:min-h-0 font-bold rounded-lg text-white shadow-xs transition-colors ${group.buttonClass}`}
            >
              {group.queueLabel}
            </Link>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        {groups.flatMap((group) =>
          group.rows.map((r) => (
            <Link
              key={`${group.key}-${r.id}`}
              href={r.href}
              className="p-3 bg-white rounded-xl border border-amber-200/70 hover:border-amber-400 hover:shadow-xs transition-all flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  {r.employeeName}
                </p>
                <p className="text-[13px] text-slate-500 mt-0.5">{r.detail}</p>
              </div>
              <span
                className={`text-sm font-semibold flex items-center gap-1 shrink-0 ${r.accentClass}`}
              >
                Xem đơn <ArrowRight className="w-3.5 h-3.5" />
              </span>
            </Link>
          )),
        )}
      </div>
    </section>
  );
}
