import Link from "next/link";
import { Download } from "lucide-react";
import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import StatusBadge from "@/components/shared/status-badge";
import { buttonClassName } from "@/components/ui/button";
import { getSignalSummaries, type BehaviorEmployee, type SummaryByEmployee } from "@/lib/behavior/queries";
import type { BehaviorRange } from "@/lib/behavior/period";
import type { BehaviorSettings } from "@/lib/behavior/settings";
import { describeSignals, LEVEL_DISPLAY, type ScoredSignal } from "@/lib/behavior/signals";
import { levelChanges, rankStaff } from "@/lib/behavior/staff-list";
import type { BehaviorView } from "@/lib/behavior/view";
import { paginate, type PageRequest } from "@/lib/pagination";
import { BEHAVIOR_PATH, behaviorExportHref, employeeBehaviorHref, viewParams } from "./links";
import SummaryTiles from "./summary-tiles";


/** `employees` đã lọc theo phòng ban/người; ô tóm tắt và danh sách cùng tính trên nhóm người đó. */
export default async function StaffTab({
  view,
  range,
  pageRequest,
  employees,
  settings,
  coverage,
}: {
  view: BehaviorView;
  range: BehaviorRange;
  pageRequest: PageRequest;
  employees: BehaviorEmployee[];
  settings: BehaviorSettings;
  /** Kỳ này và kỳ trước đã có giờ chấm công chưa. */
  coverage: { current: boolean; previous: boolean };
}) {
  const { current, previous } = await getSignalSummaries(range, settings);
  const count = (source: SummaryByEmployee, kinds: ScoredSignal[]) =>
    employees.reduce(
      (sum, { id }) => sum + kinds.reduce((total, kind) => total + (source.get(id)?.counts[kind] ?? 0), 0),
      0,
    );
  const needAttention = (source: SummaryByEmployee) =>
    employees.filter(({ id }) => source.get(id)?.level === "ATTENTION").length;
  const tile = (label: string, kinds: ScoredSignal[]) => ({
    label,
    value: count(current, kinds),
    previous: count(previous, kinds),
  });

  const people = rankStaff(employees, current, view.level);
  const improved = new Set(levelChanges(employees, current, previous).improved.map(({ id }) => id));
  const { items, controls } = paginate(people, pageRequest);
  const noRequest = tile("Đi muộn, về sớm không làm đơn", ["LATE_NO_REQUEST", "EARLY_NO_REQUEST"]);

  return (
    <>
      <SummaryTiles
        tiles={[
          { label: "Người cần chú ý", value: needAttention(current), previous: needAttention(previous) },
          tile("Đi muộn, về sớm có đơn", ["LATE_ARRIVAL", "EARLY_DEPARTURE"]),
          coverage.current && coverage.previous
            ? noRequest
            : {
                label: noRequest.label,
                value: noRequest.value,
                note: coverage.current ? "Kỳ trước chưa có giờ chấm công" : "Kỳ này chưa có giờ chấm công",
              },
          tile("Ra ngoài về trễ", ["LATE_RETURN"]),
        ]}
      />
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
        <header className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-2.5 sm:px-5">
          <h2 className="font-bold text-slate-900">{people.length} người</h2>
          {people.length > 0 && (
            // Tải file nên dùng thẻ a: Link sẽ cố mở như một trang.
            <a
              href={behaviorExportHref(view)}
              download
              className={buttonClassName({ variant: "secondary", size: "sm" })}
            >
              <Download className="h-3.5 w-3.5" aria-hidden />
              Tải Excel
            </a>
          )}
        </header>
        {items.length === 0 ? (
          <EmptyState variant="inline" title="Không có nhân viên nào khớp bộ lọc." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map(({ id, full_name, employee_code, department_name, summary }) => (
              <li key={id}>
                <Link
                  href={employeeBehaviorHref(id, view.selection)}
                  prefetch={false}
                  className="flex min-h-11 items-start gap-3 px-4 py-3 hover:bg-emerald-50 sm:px-5"
                >
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold text-slate-900">{full_name}</span>
                    <span className="block text-xs text-slate-500">
                      {[employee_code, department_name ?? "Chưa phân phòng ban"].filter(Boolean).join(" · ")}
                    </span>
                    {summary.total > 0 && (
                      <span className="mt-1 block text-sm text-slate-700">{describeSignals(summary)}</span>
                    )}
                    {improved.has(id) && (
                      <span className="mt-1 block text-xs font-medium text-emerald-700">
                        Đã cải thiện, kỳ trước là {LEVEL_DISPLAY[previous.get(id)!.level].label}
                      </span>
                    )}
                  </span>
                  <StatusBadge {...LEVEL_DISPLAY[summary.level]} className="shrink-0" />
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
