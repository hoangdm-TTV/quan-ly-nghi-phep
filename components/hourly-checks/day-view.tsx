import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import { formatDateTimeVN, formatNumber } from "@/lib/date-time";
import { getHourlyDay, type HourlyDayRow } from "@/lib/hourly-checks/queries";
import { clockLabel, hourLabel } from "@/lib/hourly-checks/rules";
import { toSlotCheck } from "@/lib/hourly-checks/slot-view";
import { paginate, type PageRequest } from "@/lib/pagination";
import AdjustmentForm from "./adjustment-form";
import DeletedChecks from "./deleted-checks";
import HourSlots from "./hour-slots";

const clockOf = (minutes: number) => clockLabel(Math.floor(minutes / 60), minutes % 60);

function deductionText({ shift, missed, auto_deduct, adjustment }: HourlyDayRow): string {
  const missing = missed.length ? `Thiếu hoặc muộn: ${missed.map(hourLabel).join(", ")}.` : "";
  if (adjustment) {
    const note = adjustment.note ? ` Lý do: ${adjustment.note}.` : "";
    return `${missing} Admin đã sửa: trừ ${formatNumber(adjustment.deducted_hours)} giờ.${note}`.trim();
  }
  if (!shift) return "Chưa có đủ giờ vào và giờ ra nên chưa tính.";
  if (!missed.length) return "Chấm đủ, không trừ.";
  return `${missing} ${auto_deduct ? `Trừ ${missed.length} giờ công.` : "Chưa trừ, chờ Admin xem."}`;
}

/** Mọi người phải chấm trong một ngày: các khung giờ, ảnh, số giờ trừ. */
export default async function HourlyDayView({ date, page }: { date: string; page: PageRequest }) {
  const rows = await getHourlyDay(date);
  if (!rows.length) {
    return <EmptyState title="Ngày này chưa có ai phải chấm" description="Thêm người ở mục Danh sách áp dụng." />;
  }
  const { items, controls } = paginate(rows, page);
  return (
    <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
      <ul className="divide-y divide-slate-200">
        {items.map((row) => (
          <li key={row.user_id} className="space-y-3 p-4 sm:p-5">
            <div>
              <h2 className="font-bold text-slate-900">{row.full_name}</h2>
              <p className="text-xs text-slate-500">
                {[row.position, row.shift && `Vào ${clockOf(row.shift[0])}, ra ${clockOf(row.shift[1])}`].filter(Boolean).join(" · ")}
              </p>
            </div>
            <HourSlots requiredHours={row.required_hours} checks={row.checks.map(toSlotCheck)} missed={row.missed} canDelete />
            {row.deletedChecks.length > 0 && (
              <DeletedChecks
                checks={row.deletedChecks.map((check) => ({
                  ...toSlotCheck(check),
                  deletion: `${check.deleted_by_name ?? "Admin"} đã xóa lúc ${formatDateTimeVN(check.deleted_at)}`,
                }))}
              />
            )}
            <p className={`text-sm ${row.missed.length && !row.adjustment ? "text-rose-800" : "text-slate-700"}`}>{deductionText(row)}</p>
            <details>
              <summary className="inline-flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand mouse:min-h-8">Sửa số giờ trừ</summary>
              <AdjustmentForm
                userId={row.user_id}
                date={date}
                adjustment={row.adjustment && { hours: row.adjustment.deducted_hours, note: row.adjustment.note }}
              />
            </details>
          </li>
        ))}
      </ul>
      <PaginationControls basePath="/timesheet/hourly" params={{ date }} {...controls} />
    </section>
  );
}
