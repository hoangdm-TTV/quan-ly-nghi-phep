import Link from "next/link";
import EmptyState from "@/components/shared/empty-state";
import { getApproverStats, getOverdueRequests, OVERDUE_HOURS, type ApproverFilter } from "@/lib/behavior/queries";
import type { BehaviorRange } from "@/lib/behavior/period";
import { formatWait } from "./format-wait";
import { requestHref } from "./links";

const sectionClass = "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs";
const headingClass = "font-bold text-slate-900";

export default async function ApproversTab({ range, filter }: { range: BehaviorRange; filter: ApproverFilter }) {
  const [approvers, overdue] = await Promise.all([
    getApproverStats(range.fromDate, range.toDate, filter),
    getOverdueRequests(filter),
  ]);
  const now = Date.now();

  return (
    <>
      <section className={sectionClass}>
        <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className={headingClass}>Đơn đang chờ duyệt quá {OVERDUE_HOURS} giờ ({overdue.total})</h2>
          <p className="text-xs text-slate-500">Tính tới lúc này, không theo kỳ; đơn chờ lâu nhất ở trên.</p>
        </header>
        {overdue.items.length === 0 ? (
          <EmptyState variant="inline" title="Không có đơn nào chờ quá lâu." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {overdue.items.map((item) => (
              <li key={item.id}>
                <Link
                  href={requestHref(item.request_type, item.id)}
                  prefetch={false}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-emerald-50 sm:px-5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{item.employee_name}</span>
                    <span className="block text-xs text-slate-500">
                      {item.request_type === "LEAVE" ? "Nghỉ phép" : "Ra ngoài"} · Chờ{" "}
                      {item.waiting_for ?? "người duyệt (chưa gán quản lý trực tiếp)"}
                    </span>
                  </span>
                  <span className="shrink-0 text-sm font-semibold tabular-nums text-rose-700">
                    {formatWait((now - item.waiting_since.getTime()) / 3_600_000)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {overdue.total > overdue.items.length && (
          <p className="border-t border-slate-100 px-4 py-3 text-xs text-slate-500 sm:px-5">
            Đang hiện {overdue.items.length} đơn chờ lâu nhất trong {overdue.total} đơn.
          </p>
        )}
      </section>

      <section className={sectionClass}>
        <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className={headingClass}>Tốc độ duyệt trong kỳ</h2>
          <p className="text-xs text-slate-500">
            Người duyệt chậm nhất ở trên. Thời gian chờ tính cả ban đêm và ngày nghỉ; đơn qua hai cấp thì mỗi cấp tính riêng.
          </p>
        </header>
        {approvers.length === 0 ? (
          <EmptyState variant="inline" title="Chưa có đơn nào được duyệt trong kỳ." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {approvers.map((approver) => {
              const metrics = [
                ["Đã xử lý", `${approver.handled} đơn`],
                ["Thời gian duyệt (trung vị)", formatWait(approver.median_hours)],
                [`Để chờ quá ${OVERDUE_HOURS} giờ`, `${approver.overdue} đơn`],
                ["Từ chối", `${approver.rejected} đơn (${Math.round((approver.rejected / approver.handled) * 100)}%)`],
              ];
              return (
                <li key={approver.approver_id} className="px-4 py-3 sm:px-5">
                  <h3 className="font-semibold text-slate-900">{approver.full_name}</h3>
                  <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-2 min-[420px]:grid-cols-2 md:grid-cols-4">
                    {metrics.map(([label, value]) => (
                      <div key={label} className="flex justify-between gap-3 min-[420px]:block">
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="text-sm font-semibold tabular-nums text-slate-900">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </>
  );
}
