import Link from "next/link";
import type { RecentActivityItem } from "@/lib/dashboard/queries";
import { ActivityStatusBadge } from "@/components/dashboard/home/shared";
import { formatDateTimeVN } from "@/lib/date-time";
import EmptyState from "@/components/shared/empty-state";

export default function PersonalActivity({
  activities,
}: {
  activities: RecentActivityItem[];
}) {
  return (
    <section className="rounded-2xl border border-slate-200/70 bg-white p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] sm:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900">Đơn của tôi</h2>
          <p className="text-sm text-slate-500">
            Theo dõi các đơn nghỉ phép và ra ngoài gần đây
          </p>
        </div>
        <div className="flex flex-wrap gap-2 text-sm font-semibold">
          <Link
            href="/leave?tab=mine"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50"
          >
            Xem đơn nghỉ phép
          </Link>
          <Link
            href="/out-office?tab=mine"
            className="inline-flex min-h-11 items-center rounded-lg border border-slate-200 px-3 py-2 text-slate-700 hover:bg-slate-50"
          >
            Xem đơn ra ngoài
          </Link>
        </div>
      </div>
      {activities.length === 0 ? (
        <EmptyState variant="box" title="Chưa có đơn nào gần đây." />
      ) : (
        <>
        <ul className="divide-y divide-slate-100 border-y border-slate-100 md:hidden">
          {activities.map((item) => (
            <li key={`m-${item.type}-${item.id}`}>
              <Link href={item.link} className="flex items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-slate-800">
                    {item.type === "LEAVE" ? "Nghỉ phép" : "Ra ngoài"}
                  </p>
                  <p className="text-xs text-slate-600">{item.dateInfo}</p>
                  {item.title && (
                    <p className="truncate text-xs text-slate-400">{item.title}</p>
                  )}
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1">
                  <ActivityStatusBadge status={item.status} />
                  <span className="whitespace-nowrap text-[11px] text-slate-400">
                    {formatDateTimeVN(item.createdAt)}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[36rem] text-left text-sm">
            <thead className="border-y border-slate-100 text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-3">Loại đơn</th>
                <th className="px-3 py-3">Thời gian</th>
                <th className="px-3 py-3">Trạng thái</th>
                <th className="px-3 py-3">Cập nhật</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activities.map((item) => (
                <tr
                  key={`${item.type}-${item.id}`}
                  className="relative cursor-pointer transition-colors hover:bg-slate-50"
                >
                  <td className="px-3 py-3 font-semibold text-slate-800">
                    {/* Lớp phủ after: phủ cả hàng → bấm chỗ nào trong hàng cũng mở đơn */}
                    <Link
                      href={item.link}
                      className="rounded-sm after:absolute after:inset-0 after:content-[''] hover:underline focus-visible:outline-none focus-visible:after:ring-2 focus-visible:after:ring-inset focus-visible:after:ring-emerald-600"
                    >
                      {item.type === "LEAVE" ? "Nghỉ phép" : "Ra ngoài"}
                    </Link>
                  </td>
                  <td className="px-3 py-3 text-slate-600">
                    <span className="block">{item.dateInfo}</span>
                    <span className="block max-w-sm truncate text-xs text-slate-400">
                      {item.title}
                    </span>
                  </td>
                  <td className="px-3 py-3">
                    <ActivityStatusBadge status={item.status} />
                  </td>
                  <td className="whitespace-nowrap px-3 py-3 text-slate-500">
                    {formatDateTimeVN(item.createdAt)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </>
      )}
    </section>
  );
}
