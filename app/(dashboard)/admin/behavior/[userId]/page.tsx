import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import EmployeeAppUsage from "@/components/admin/behavior/employee-app-usage";
import EmployeeAttendance from "@/components/admin/behavior/employee-attendance";
import EmployeeNotes from "@/components/admin/behavior/employee-notes";
import BehaviorFilters from "@/components/admin/behavior/behavior-filters";
import { BEHAVIOR_PATH, behaviorHref, dateParams, requestHref } from "@/components/admin/behavior/links";
import PeriodBarChart from "@/components/reports/period-bar-chart";
import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import StatusBadge from "@/components/shared/status-badge";
import { canManageHr } from "@/lib/auth/admin-account";
import { requireAuth } from "@/lib/auth/permissions";
import { COMPARE_DAYS } from "@/lib/behavior/notes";
import { getEmployeeNotes } from "@/lib/behavior/notes-store";
import {
  behaviorRange,
  countsAsOneMonth,
  lastDayOfMonth,
  parseBehaviorSelection,
  shiftMonth,
  type BehaviorDateParams,
} from "@/lib/behavior/period";
import { getBehaviorEmployee, getEmployeeSignals } from "@/lib/behavior/queries";
import { getBehaviorSettings } from "@/lib/behavior/settings-store";
import {
  describeSignals,
  LEVEL_DISPLAY,
  SIGNAL_GROUPS,
  SIGNAL_LABELS,
  summarizeSignals,
} from "@/lib/behavior/signals";
import { addDays, formatIsoDateRangeVN, formatIsoDateVN } from "@/lib/date-time";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { paginate, parsePageRequest, type PageParams } from "@/lib/pagination";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import { isUuid } from "@/lib/validation/uuid";

export const metadata = { title: "Đánh giá hành vi" };

/** Biểu đồ luôn có ít nhất 6 tháng để thấy xu hướng, kể cả khi chỉ xem một ngày. */
const MIN_TREND_MONTHS = 6;
const MAX_TREND_MONTHS = 24;
const cardClass = "rounded-2xl border border-slate-200 bg-white shadow-xs";

export default async function EmployeeBehaviorPage(props: {
  params: Promise<{ userId: string }>;
  searchParams?: Promise<BehaviorDateParams & PageParams>;
}) {
  const user = await requireAuth();
  if (!canManageHr(user)) redirect("/");
  const { userId } = await props.params;
  if (!isUuid(userId)) notFound();

  const today = getVietnamDateOnly();
  const params = (await props.searchParams) ?? {};
  const selection = parseBehaviorSelection(params, today);
  const pageRequest = parsePageRequest(params);
  const range = behaviorRange(selection, today);
  const lastMonth = range.toDate.slice(0, 7);
  const months = [lastMonth];
  while (
    months.length < MIN_TREND_MONTHS ||
    (months.length < MAX_TREND_MONTHS && months[0] > range.fromDate.slice(0, 7))
  ) {
    months.unshift(shiftMonth(lastMonth, -months.length));
  }
  const trendFrom = `${months[0]}-01`;
  const [employee, settings, notes] = await Promise.all([
    getBehaviorEmployee(userId),
    getBehaviorSettings(),
    getEmployeeNotes(userId),
  ]);
  if (!employee) notFound();
  // Đủ cho biểu đồ, kỳ đang xem và phần so sánh trước/sau của từng ghi chú.
  const eventsFrom = [trendFrom, range.fromDate, ...notes.map(({ talked_on }) => addDays(talked_on, -COMPARE_DAYS))]
    .reduce((earliest, day) => (day < earliest ? day : earliest));
  const events = await getEmployeeSignals(userId, eventsFrom, lastDayOfMonth(today.slice(0, 7)), settings);

  const periodEvents = events.filter(({ day }) => day >= range.fromDate && day <= range.toDate);
  const { items, controls } = paginate(periodEvents, pageRequest);
  const oneMonth = countsAsOneMonth(range);
  const summary = summarizeSignals(
    periodEvents.map(({ kind, day, minutes }) => ({
      kind,
      month: oneMonth ? "" : day.slice(0, 7),
      count: 1,
      minutes,
    })),
    settings,
  );
  const nearDayOff = summary.counts.NEAR_DAY_OFF ?? 0;

  return (
    <div className="mx-auto max-w-5xl space-y-4">
      <header className={`${cardClass} p-4 sm:p-6`}>
        <Link
          href={behaviorHref({ tab: "staff", selection, departmentId: "", employeeId: "", level: "" })}
          className="inline-flex min-h-11 items-center text-xs font-semibold text-emerald-800 hover:underline mouse:min-h-0"
        >
          ← Quay lại danh sách
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1">
          <h1 className="text-xl font-black text-slate-900 sm:text-2xl">{employee.full_name}</h1>
          <StatusBadge {...LEVEL_DISPLAY[summary.level]} />
        </div>
        <p className="mt-1 text-sm text-slate-500">
          {[employee.employee_code, employee.department_name ?? "Chưa phân phòng ban"].filter(Boolean).join(" · ")}
        </p>
        <div className="mt-4">
          <BehaviorFilters
            action={`${BEHAVIOR_PATH}/${userId}`}
            hiddenParams={{ pageSize: String(pageRequest.pageSize) }}
            selection={selection}
          />
        </div>
        <p className="mt-3 text-sm text-slate-700">
          <strong>{formatIsoDateRangeVN(range.fromDate, range.toDate)}:</strong>{" "}
          {summary.total > 0 ? `${describeSignals(summary)}.` : "không có dấu hiệu nào."}
        </p>
        {nearDayOff > 0 && (
          <p className="mt-1 text-sm text-slate-500">
            Tham khảo: nghỉ sát Chủ nhật/ngày lễ {nearDayOff} lần (không tính vào mức).
          </p>
        )}
      </header>

      <section className={`${cardClass} p-4 sm:p-5`}>
        <h2 className="mb-4 font-bold text-slate-900">Số dấu hiệu theo tháng</h2>
        <PeriodBarChart
          scrollAfter={MIN_TREND_MONTHS}
          periods={months.map((month) => ({
            key: month,
            label: `${month.slice(5)}/${month.slice(2, 4)}`,
            fromDate: `${month}-01`,
            toDate: lastDayOfMonth(month),
          }))}
          series={SIGNAL_GROUPS.map(({ label, color, kinds }) => ({
            label,
            color,
            values: months.map(
              (month) =>
                events.filter(({ kind, day }) => day.startsWith(month) && (kinds as string[]).includes(kind)).length,
            ),
          }))}
        />
      </section>

      <EmployeeNotes userId={userId} notes={notes} events={events} today={today} />

      <section id="dau-hieu" className={`${cardClass} scroll-mt-24 overflow-hidden`}>
        <header className="border-b border-slate-100 px-4 py-3 sm:px-5">
          <h2 className="font-bold text-slate-900">Từng dấu hiệu</h2>
          <p className="text-xs text-slate-500">Trong kỳ đang xem, mới nhất ở trên. Bấm để mở đơn hoặc bảng chấm công.</p>
        </header>
        {periodEvents.length === 0 ? (
          <EmptyState variant="inline" title="Không có dấu hiệu nào trong kỳ." />
        ) : (
          <ul className="divide-y divide-slate-100">
            {items.map(({ kind, day, minutes, request_type, request_id }) => (
              <li key={`${kind}:${request_id}:${day}`}>
                <Link
                  href={requestHref(request_type, request_id)}
                  prefetch={false}
                  className="flex min-h-11 items-center gap-3 px-4 py-2.5 text-sm hover:bg-emerald-50 sm:px-5"
                >
                  <span className="shrink-0 tabular-nums text-slate-500">{formatIsoDateVN(day)}</span>
                  <span className="min-w-0 flex-1 font-medium text-slate-900">
                    {SIGNAL_LABELS[kind]}
                    {minutes > 0 && ` ${formatMinutesVN(minutes)}`}
                  </span>
                  {kind === "NEAR_DAY_OFF" && <span className="shrink-0 text-xs text-slate-500">Tham khảo</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
        <PaginationControls
          basePath={`${BEHAVIOR_PATH}/${userId}`}
          params={dateParams(selection)}
          hash="dau-hieu"
          {...controls}
        />
      </section>

      <EmployeeAttendance userId={userId} settings={settings} />
      <EmployeeAppUsage userId={userId} fromDate={range.fromDate} toDate={range.toDate} />
    </div>
  );
}
