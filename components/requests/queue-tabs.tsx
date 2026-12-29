import Link from "next/link";
import {
  canApproveOutOfficeRequests,
  canApproveWorkflowRequests,
  canConfirmOutOfficeDepartures,
  canConfirmOutOfficeReturns,
} from "@/lib/auth/roles";
import { getApprovalCounts } from "@/lib/dashboard/approval-counts";
import type { SafeUser } from "@/lib/types/user";

export type QueueKey = "leave" | "out-office" | "departures" | "returns";

/** Chuyển giữa các hàng đợi người dùng được xử lý, kèm số đơn. Chỉ có một hàng đợi thì không hiện. */
export default async function QueueTabs({ user, current }: { user: SafeUser; current: QueueKey }) {
  // Cùng số đếm với badge ở menu (đã cache trong một lần tải trang).
  const counts = await getApprovalCounts(user);
  const queues = [
    { key: "leave", label: "Nghỉ phép", href: "/approvals/leave", count: counts.leave, show: canApproveWorkflowRequests(user) },
    { key: "out-office", label: "Ra ngoài", href: "/approvals/out-office", count: counts.outOffice, show: canApproveOutOfficeRequests(user) },
    { key: "departures", label: "Xác nhận ra", href: "/approvals/out-office/departures", count: counts.outOfficeDepartures, show: canConfirmOutOfficeDepartures(user) },
    { key: "returns", label: "Xác nhận về", href: "/approvals/out-office/returns", count: counts.outOfficeReturns, show: canConfirmOutOfficeReturns(user) },
  ].filter((queue) => queue.show);
  if (queues.length < 2) return null;

  return (
    <nav aria-label="Các hàng đợi cần xử lý" className="flex gap-1 rounded-xl bg-slate-200/60 p-1 sm:w-fit">
      {queues.map((queue) => {
        const active = queue.key === current;
        return (
          <Link
            key={queue.key}
            href={queue.href}
            aria-current={active ? "page" : undefined}
            className={`flex min-h-11 flex-1 flex-col items-center justify-center gap-x-2 rounded-lg px-1 py-1 text-center text-xs font-bold leading-tight sm:flex-none sm:flex-row sm:px-4 sm:text-sm mouse:min-h-9 ${
              active ? "bg-white text-brand shadow-xs" : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <span className="whitespace-nowrap">{queue.label}</span>
            <span
              className={`rounded-full px-1.5 text-[11px] leading-4 tabular-nums ${
                queue.count > 0 ? "bg-amber-500 text-white" : "text-slate-500"
              }`}
              aria-label={`${queue.count} đơn`}
            >
              {queue.count}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
