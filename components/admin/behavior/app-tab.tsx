import Link from "next/link";
import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import { ACTIVITY_SECTION_LABELS } from "@/lib/activity/sections";
import { ACTIVITY_RETENTION_DAYS, getActivityUsage, purgeOldActivityDays } from "@/lib/activity/store";
import type { BehaviorEmployee } from "@/lib/behavior/queries";
import type { BehaviorRange } from "@/lib/behavior/period";
import { formatIsoDateVN } from "@/lib/date-time";
import type { BehaviorView } from "@/lib/behavior/view";
import { paginate, type PageRequest } from "@/lib/pagination";
import { BEHAVIOR_PATH, employeeBehaviorHref, viewParams } from "./links";

const TOP_SECTIONS = 3;
const sectionClass = "overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs";

export default async function AppTab({
  view,
  range,
  pageRequest,
  employees,
}: {
  view: BehaviorView;
  range: BehaviorRange;
  pageRequest: PageRequest;
  employees: BehaviorEmployee[];
}) {
  let usage;
  try {
    await purgeOldActivityDays();
    usage = await getActivityUsage(range.fromDate, range.toDate);
  } catch (error) {
    console.error("[Behavior App Usage Error]", error);
    return (
      <div role="alert" className="rounded-2xl border border-amber-200 bg-amber-50 p-5 text-sm text-amber-900">
        Chưa đọc được số liệu dùng app. Hãy chạy <code>npm run migrate</code> (migration 027) rồi tải lại trang.
      </div>
    );
  }

  // Người lâu không dùng app đứng đầu; sort ổn định nên cùng ngày thì giữ thứ tự tên.
  const people = employees
    .map((employee) => ({ ...employee, usage: usage.users.get(employee.id) }))
    .sort((a, b) => (a.usage?.lastDay ?? "").localeCompare(b.usage?.lastDay ?? ""));
  const { items, controls } = paginate(people, pageRequest);
  const mostDays = usage.sections[0]?.days ?? 0;

  return (
    <>
      <p className="rounded-2xl border border-slate-200 bg-white p-4 text-sm text-slate-600 shadow-xs">
        {usage.recordedSince
          ? `Ghi nhận từ ${formatIsoDateVN(usage.recordedSince)}.`
          : "Chưa ghi nhận lượt dùng nào."}{" "}
        Chỉ lưu người dùng đã mở mục nào trong ngày nào, không lưu giờ, loại máy hay nội dung; giữ{" "}
        {ACTIVITY_RETENTION_DAYS} ngày. Số liệu này chỉ để tham khảo, không tính vào mức đánh giá.
      </p>

      <section className={sectionClass}>
        <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className="font-bold text-slate-900">Mục được mở nhiều (toàn công ty)</h2>
          <p className="text-xs text-slate-500">Mỗi người mở một mục trong một ngày tính là một lượt.</p>
        </header>
        {usage.sections.length === 0 ? (
          <EmptyState variant="inline" title="Chưa có số liệu trong kỳ này." />
        ) : (
          <ul className="space-y-3 p-4 sm:p-5">
            {usage.sections.map(({ section, people: count, days }) => (
              <li key={section}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-medium text-slate-800">{ACTIVITY_SECTION_LABELS[section]}</span>
                  <span className="shrink-0 tabular-nums text-slate-600">
                    {count} người · {days} lượt
                  </span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <div className="h-full rounded-full bg-emerald-600" style={{ width: `${(days / mostDays) * 100}%` }} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={sectionClass}>
        <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className="font-bold text-slate-900">Từng người</h2>
          <p className="text-xs text-slate-500">Người lâu chưa dùng app ở trên.</p>
        </header>
        {items.length === 0 ? (
          <EmptyState variant="inline" title="Không có nhân viên nào khớp bộ lọc." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map(({ id, full_name, department_name, usage: used }) => (
              <li key={id}>
                <Link
                  href={employeeBehaviorHref(id, view.selection)}
                  prefetch={false}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-emerald-50 sm:px-5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{full_name}</span>
                    <span className="block text-xs text-slate-500">{department_name ?? "Chưa phân phòng ban"}</span>
                    {used && used.sections.length > 0 && (
                      <span className="mt-1 block text-sm text-slate-700">
                        Hay mở: {used.sections.slice(0, TOP_SECTIONS).map((key) => ACTIVITY_SECTION_LABELS[key]).join(", ")}
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-slate-900">{used?.days ?? 0} ngày</span>
                    <span className="block text-xs text-slate-500">
                      {used ? `Gần nhất ${formatIsoDateVN(used.lastDay)}` : "Chưa ghi nhận"}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <PaginationControls basePath={BEHAVIOR_PATH} params={viewParams(view)} {...controls} />
      </section>
    </>
  );
}
