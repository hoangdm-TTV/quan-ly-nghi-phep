import Link from "next/link";
import { AlertCircle } from "lucide-react";

export default function ApprovalNotice({
  leaveCount = 0,
  outOfficeCount = 0,
  departureCount = 0,
  returnCount = 0,
}: {
  leaveCount?: number;
  outOfficeCount?: number;
  departureCount?: number;
  returnCount?: number;
}) {
  const items = [
    {
      key: "leave",
      count: leaveCount,
      summary: "nghỉ phép",
      href: "/approvals/leave",
      label: "Duyệt nghỉ phép",
      buttonClass: "bg-brand hover:bg-brand-dark",
    },
    {
      key: "out-office",
      count: outOfficeCount,
      summary: "ra ngoài",
      href: "/approvals/out-office",
      label: "Duyệt ra ngoài",
      buttonClass: "bg-slate-800 hover:bg-slate-900",
    },
    {
      key: "departures",
      count: departureCount,
      summary: "chờ xác nhận ra",
      href: "/approvals/out-office/departures",
      label: "Xác nhận ra ngoài",
      buttonClass: "bg-amber-600 hover:bg-amber-700",
    },
    {
      key: "returns",
      count: returnCount,
      summary: "chờ xác nhận về",
      href: "/approvals/out-office/returns",
      label: "Xác nhận đã về",
      buttonClass: "bg-teal-700 hover:bg-teal-800",
    },
  ].filter((item) => item.count > 0);

  const total = items.reduce((sum, item) => sum + item.count, 0);
  if (total === 0) return null;

  return (
    <section
      role="status"
      className="flex flex-col gap-3 rounded-2xl border border-amber-300/90 border-l-4 border-l-amber-500 bg-gradient-to-r from-amber-50 via-amber-50/60 to-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <div className="flex items-start gap-3">
        <span className="relative mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-amber-500 text-white shadow-xs">
          <AlertCircle className="h-5 w-5" />
          <span className="absolute -right-1 -top-1 flex h-3 w-3">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400 opacity-75" />
            <span className="relative inline-flex h-3 w-3 rounded-full bg-amber-500 ring-2 ring-white" />
          </span>
        </span>
        <div>
          <p className="font-bold text-amber-950">
            Có {total} đơn cần bạn xử lý
          </p>
          <p className="text-sm text-amber-800">
            {items.map((item) => `${item.count} ${item.summary}`).join(" · ")}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => (
          <Link
            key={item.key}
            href={item.href}
            className={`inline-flex min-h-11 items-center rounded-xl px-3.5 py-2 text-sm font-bold text-white shadow-xs transition hover:-translate-y-0.5 ${item.buttonClass}`}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
