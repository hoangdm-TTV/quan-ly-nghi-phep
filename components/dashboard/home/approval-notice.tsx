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
      buttonClass: "bg-[#005a3c] hover:bg-[#044e3f]",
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
      className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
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
            className={`rounded-lg px-3 py-2 text-sm font-bold text-white ${item.buttonClass}`}
          >
            {item.label}
          </Link>
        ))}
      </div>
    </section>
  );
}
