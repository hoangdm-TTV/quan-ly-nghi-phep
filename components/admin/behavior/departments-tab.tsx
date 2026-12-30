import Link from "next/link";
import EmptyState from "@/components/shared/empty-state";
import { getSignalSummaries, type BehaviorEmployee } from "@/lib/behavior/queries";
import type { BehaviorRange } from "@/lib/behavior/period";
import type { BehaviorSettings } from "@/lib/behavior/settings";
import { compareDepartments, type DepartmentStat } from "@/lib/behavior/staff-list";
import type { BehaviorView } from "@/lib/behavior/view";
import { formatNumber } from "@/lib/date-time";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { behaviorHref } from "./links";

function Change({ average, previousAverage }: DepartmentStat) {
  const change = Math.round((average - previousAverage) * 10) / 10;
  if (change === 0) return <span className="text-slate-500">Bằng kỳ trước</span>;
  return change > 0 ? (
    <span className="text-rose-700">Tăng {formatNumber(change)}</span>
  ) : (
    <span className="text-emerald-700">Giảm {formatNumber(-change)}</span>
  );
}

export default async function DepartmentsTab({
  view,
  range,
  employees,
  settings,
}: {
  view: BehaviorView;
  range: BehaviorRange;
  employees: BehaviorEmployee[];
  settings: BehaviorSettings;
}) {
  const { current, previous } = await getSignalSummaries(range, settings);
  const departments = compareDepartments(employees, current, previous);
  const highest = departments[0]?.average ?? 0;

  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
        <h2 className="font-bold text-slate-900">Trung bình dấu hiệu mỗi người</h2>
        <p className="text-xs text-slate-500">
          Lấy tổng dấu hiệu chia số người nên phòng đông không bị thiệt. Phòng ít người thì một người cũng làm số này
          thay đổi nhiều. Bấm để xem từng người.
        </p>
      </header>
      {departments.length === 0 ? (
        <EmptyState variant="inline" title="Chưa có nhân viên nào." />
      ) : (
        <ul className="divide-y divide-slate-100">
          {departments.map((department) => (
            <li key={department.id ?? UNASSIGNED_FILTER}>
              <Link
                href={behaviorHref({
                  ...view,
                  tab: "staff",
                  departmentId: department.id ?? UNASSIGNED_FILTER,
                  employeeId: "",
                  level: "",
                })}
                prefetch={false}
                className="block px-4 py-3 hover:bg-emerald-50 sm:px-5"
              >
                <span className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-semibold text-slate-900">{department.name}</span>
                  <span className="shrink-0 font-bold tabular-nums text-slate-900">
                    {formatNumber(department.average)}
                  </span>
                </span>
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-slate-100" aria-hidden>
                  <span
                    className="block h-full rounded-full bg-emerald-600"
                    style={{ width: highest ? `${(department.average / highest) * 100}%` : 0 }}
                  />
                </span>
                <span className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-slate-600">
                  <span>
                    {department.people} người, {department.attention} người cần chú ý
                  </span>
                  <Change {...department} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
