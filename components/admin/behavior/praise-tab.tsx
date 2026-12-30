import Link from "next/link";
import { Award } from "lucide-react";
import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import { cleanStreakOf, MAX_STREAK_MONTHS } from "@/lib/behavior/clean-streak";
import { shiftMonth } from "@/lib/behavior/period";
import { getEmployeeRecords, type BehaviorEmployee } from "@/lib/behavior/queries";
import type { BehaviorSettings } from "@/lib/behavior/settings";
import type { BehaviorView } from "@/lib/behavior/view";
import { paginate, type PageRequest } from "@/lib/pagination";
import { BEHAVIOR_PATH, employeeBehaviorHref, viewParams } from "./links";

const monthText = (month: string) => `${month.slice(5)}/${month.slice(0, 4)}`;

/** Người nhiều tháng liên tiếp không có dấu hiệu nào, để ghi nhận. */
export default async function PraiseTab({
  view,
  today,
  pageRequest,
  employees,
  settings,
}: {
  view: BehaviorView;
  today: string;
  pageRequest: PageRequest;
  employees: BehaviorEmployee[];
  settings: BehaviorSettings;
}) {
  const oldest = `${shiftMonth(today.slice(0, 7), -MAX_STREAK_MONTHS)}-01`;
  const streaks = new Map(
    (await getEmployeeRecords(oldest, today, settings)).map((record) => [
      record.employee_id,
      cleanStreakOf(record, today),
    ]),
  );
  const people = employees
    .flatMap((employee) => {
      const streak = streaks.get(employee.id);
      return streak && streak.months >= settings.praiseMonths ? [{ ...employee, streak }] : [];
    })
    .sort((a, b) => b.streak.months - a.streak.months || b.streak.checkedMonths - a.streak.checkedMonths);
  const { items, controls } = paginate(people, pageRequest);

  return (
    <>
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className="font-bold text-slate-900">
            {people.length} người không có dấu hiệu nào từ {settings.praiseMonths} tháng liên tiếp
          </h2>
          <p className="text-xs text-slate-500">
            Chỉ cộng tháng đã trọn, tối đa {MAX_STREAK_MONTHS} tháng, tính từ khi có tài khoản. Tháng chưa có giờ chấm
            công thì chỉ xét theo đơn, hãy xem số tháng đã đối chiếu trước khi khen.
          </p>
        </header>
        {items.length === 0 ? (
          <EmptyState
            variant="inline"
            title={`Chưa có ai đủ ${settings.praiseMonths} tháng trọn vẹn không có dấu hiệu.`}
          />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map(({ id, full_name, department_name, streak }) => (
              <li key={id}>
                <Link
                  href={employeeBehaviorHref(id, view.selection)}
                  prefetch={false}
                  className="flex items-start gap-3 px-4 py-3 hover:bg-emerald-50 sm:px-5"
                >
                  <Award className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{full_name}</span>
                    <span className="block text-xs text-slate-500">{department_name ?? "Chưa phân phòng ban"}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-sm font-semibold tabular-nums text-slate-900">
                      {streak.months} tháng, từ {monthText(streak.since)}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {streak.checkedMonths > 0
                        ? `${streak.checkedMonths} tháng có giờ chấm công`
                        : "Chưa có giờ chấm công"}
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
