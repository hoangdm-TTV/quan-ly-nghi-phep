import { redirect } from "next/navigation";
import { Table2 } from "lucide-react";
import EmptyState from "@/components/shared/empty-state";
import { paginate, parsePageRequest } from "@/lib/pagination";
import PaginationControls from "@/components/shared/pagination-controls";
import CompanyAttendanceTable from "@/components/timesheet/company-attendance-table";
import CompanyTimesheetFilters from "@/components/timesheet/company-filters";
import CompanyTimesheetTable from "@/components/timesheet/company-table";
import MonthLinks from "@/components/timesheet/month-links";
import SheetMonthTable from "@/components/timesheet/sheet-month-table";
import ViewLinks from "@/components/timesheet/view-links";
import ProvisionalNotice, { ComputedNotice } from "@/components/timesheet/provisional-notice";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import { formatDateTimeVN, formatNumber } from "@/lib/date-time";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { getHourlyDeductions } from "@/lib/hourly-checks/deductions";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { getAttendanceMonths, getCompanyAttendance } from "@/lib/timesheet/attendance";
import { filterCompanyRows, orgOptions, sectionOptions } from "@/lib/timesheet/company-filter";
import { DILIGENCE_BONUS, MAX_HOURS_OFF, monthlyHoursOff, type DiligenceFilter } from "@/lib/timesheet/diligence";
import { isClockTime } from "@/lib/timesheet/cells";
import { holidayDays } from "@/lib/timesheet/check";
import { monthLabel, validMonth } from "@/lib/timesheet/month";
import { getOutings } from "@/lib/timesheet/outings";
import type { TimesheetTotals } from "@/lib/timesheet/types";
import { workedView } from "@/lib/timesheet/worked-view";
import { getCompanyTimesheet, getVisibleTimesheets } from "@/lib/timesheet/queries";
import { knownDays, openDayOf, workedMonth, type MonthHours } from "@/lib/timesheet/work-rules";


/** "company": số công đã tổng hợp. "attendance": giờ chấm công vào/ra. */
export type CompanyMonthKind = "company" | "attendance";

const TEXT = {
  company: { title: "Bảng công công ty", draft: "Bản nháp bảng công", empty: "Chưa có tháng nào có số công hoặc giờ chấm", mainView: "Tổng hợp", dailyView: "Từng ngày" },
  attendance: { title: "Dữ liệu chấm công", draft: "Bản nháp chấm công", empty: "Chưa có tháng nào có giờ chấm công", mainView: "Giờ chấm", dailyView: "Bảng công tạm tính" },
};

/** Bản nháp có thể có dòng chưa có số tổng. */
const NO_TOTALS: TimesheetTotals = {
  workDays: 0, dayHours: 0, dayOvertime: 0, nightHours: 0, nightOvertime: 0,
  sundayDay: 0, sundayNight: 0, holidayDay: 0, holidayNight: 0,
};

export const companyMonthPath = (hasTotals: boolean) => `/timesheet/${hasTotals ? "company" : "attendance"}`;

export type CompanyMonthSearchParams = Promise<{
  month?: string;
  draft?: string;
  /** "cong": bảng công từng ngày; bỏ trống: giờ chấm hoặc số tổng hợp, tuỳ trang. */
  view?: string;
  q?: string;
  departmentId?: string;
  teamId?: string;
  section?: string;
  account?: string;
  diligence?: string;
  page?: string;
  pageSize?: string;
}>;

/**
 * Trang một tháng của cả công ty. Bảng công: tháng Kế toán chưa tổng hợp thì tính từ giờ chấm. Chấm công: tháng
 * không còn giờ chấm thì chuyển sang bảng công.
 */
export default async function CompanyMonthView({
  kind,
  ...props
}: {
  kind: CompanyMonthKind;
  searchParams?: CompanyMonthSearchParams;
}) {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) redirect("/");
  const isAttendance = kind === "attendance";
  const basePath = companyMonthPath(!isAttendance);

  const searchParams = (await props.searchParams) ?? {};
  const requested = validMonth(searchParams.month);
  const isDraft = searchParams.draft === "1" && Boolean(requested);
  const [timesheets, attendance] = await Promise.all([getVisibleTimesheets(), getAttendanceMonths()]);
  const withTotals = timesheets.filter((item) => item.has_totals);
  const monthsOf = (items: Array<{ month: string }>) => items.map((item) => item.month);
  const attendanceMonths = monthsOf(attendance);
  const totalMonths = monthsOf(withTotals);
  const months = isAttendance ? attendanceMonths : [...new Set([...totalMonths, ...attendanceMonths])].sort().reverse();
  if (isAttendance && !isDraft && requested && !months.includes(requested) && totalMonths.includes(requested)) {
    redirect(`${companyMonthPath(true)}?month=${requested}`);
  }
  const month = isDraft || (requested && months.includes(requested)) ? requested : months[0];
  const q = typeof searchParams.q === "string" ? searchParams.q.trim().slice(0, 100) : "";

  /** Bảng công của tháng chưa có số của Kế toán: tính từ giờ chấm. */
  const isComputed = !isAttendance && !isDraft && Boolean(month) && !totalMonths.includes(month!);
  const readRows = () =>
    !isDraft && (isAttendance || isComputed) ? getCompanyAttendance(month!) : getCompanyTimesheet(month!, isDraft);
  const all = month ? await readRows() : [];
  if (isDraft && all.length > 0 && all.some((row) => row.totals) === isAttendance) {
    redirect(`${companyMonthPath(isAttendance)}?month=${month}&draft=1`);
  }
  const sections = sectionOptions(all);
  const section = sections.find((item) => item.id === searchParams.section)?.id ?? "";
  const { departments, teams } = orgOptions(all);
  const departmentId =
    searchParams.departmentId === UNASSIGNED_FILTER
      ? UNASSIGNED_FILTER
      : (departments.find((item) => item.id === searchParams.departmentId)?.id ?? "");
  const teamId =
    searchParams.teamId === UNASSIGNED_FILTER
      ? UNASSIGNED_FILTER
      : (teams.find(
          (item) => item.id === searchParams.teamId && (!departmentId || item.department_id === departmentId),
        )?.id ?? "");
  const unlinkedOnly = searchParams.account === "none";
  const diligence: DiligenceFilter =
    !isAttendance && (searchParams.diligence === "yes" || searchParams.diligence === "no") ? searchParams.diligence : "";
  const holidays = holidayDays(all);
  const openFrom = openDayOf(all);
  const outings = (isAttendance || isComputed) && month ? await getOutings(month) : undefined;
  const deductions = outings && month ? await getHourlyDeductions(all, month, outings) : undefined;
  const workedOf = (row: (typeof all)[number]) =>
    workedMonth(row, month ?? "", holidays, {
      openFrom,
      outings: outings?.get(row.user_id ?? ""),
      deductions: deductions?.get(row.id),
    });
  const computed = isComputed ? all.map(workedOf) : null;
  const hoursOff =
    isAttendance || !month ? [] : monthlyHoursOff(computed ? computed.map((item) => knownDays(item, openFrom)) : all, month);
  const isDailyView = searchParams.view === "cong";
  const hoursOf = (row: (typeof all)[number], index: number): MonthHours =>
    isAttendance ? workedOf(row) : (computed?.[index] ?? { days: row.days, totals: row.totals ?? NO_TOTALS, checkDays: [] });
  const rows = filterCompanyRows(
    all.map((row, index) => ({
      ...row,
      worked: hoursOf(row, index),
      totals: computed?.[index].totals ?? row.totals,
      checkDays: computed?.[index].checkDays,
      hoursOff: hoursOff[index] ?? null,
    })),
    { q, departmentId, teamId, section, unlinkedOnly, diligence },
  );

  const { items: pageRows, controls } = paginate(rows, parsePageRequest(searchParams));

  const updatedAt = attendance.find((item) => item.month === month)?.updated_at;
  // Giờ vào/ra chỉ hiện tới ngày cuối cùng đã có dữ liệu.
  const lastDay = Math.max(0, ...all.map((row) => row.days.findLastIndex((cells) => cells.some(Boolean)) + 1));

  const isDayOpen = all.some((row) => row.days[openFrom - 1]?.some(isClockTime));

  const shown = isDraft || isAttendance ? undefined : withTotals.find((item) => item.month === month);

  const filterParams = {
    month,
    draft: isDraft ? "1" : undefined,
    view: isDailyView ? "cong" : undefined,
    q,
    departmentId,
    teamId,
    section,
    account: unlinkedOnly ? "none" : undefined,
    diligence: diligence || undefined,
  };
  /** Đổi tháng vẫn giữ bộ lọc đang chọn. */
  const monthHref = (value: string, dailyView = isDailyView) => {
    const params = new URLSearchParams({ month: value, pageSize: String(controls.pageSize) });
    if (isDraft) params.set("draft", "1");
    if (dailyView) params.set("view", "cong");
    if (q) params.set("q", q);
    if (departmentId) params.set("departmentId", departmentId);
    if (teamId) params.set("teamId", teamId);
    if (section) params.set("section", section);
    if (unlinkedOnly) params.set("account", "none");
    if (diligence) params.set("diligence", diligence);
    return `${basePath}?${params}`;
  };

  return (
    <main className="mx-auto max-w-7xl space-y-4">
      <TimesheetPageHeader
        title={isDraft && month ? `${TEXT[kind].draft} ${monthLabel(month)}` : TEXT[kind].title}
        description={
          isAttendance
            ? `Giờ vào/ra từng ngày và số công ứng dụng tạm tính từ giờ chấm. Số công chính thức vẫn theo Kế toán.${
                !isDraft && updatedAt ? ` Cập nhật lúc ${formatDateTimeVN(updatedAt)}.` : ""
              }`
            : `${isDailyView ? "" : "Bấm vào tên để xem công từng ngày của một người. "}Cả tháng nghỉ không quá ${MAX_HOURS_OFF} giờ thì được ${formatNumber(DILIGENCE_BONUS)} đ chuyên cần.`
        }
      />
      {!isDraft && month && (
        <MonthLinks months={months} selected={month} hrefs={months.map((item) => monthHref(item))} />
      )}
      {month && all.length > 0 && (
        <ViewLinks
          links={[
            { label: TEXT[kind].mainView, href: monthHref(month, false), isCurrent: !isDailyView },
            { label: TEXT[kind].dailyView, href: monthHref(month, true), isCurrent: isDailyView },
          ]}
        />
      )}
      {isAttendance && isDailyView && isDayOpen && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          Bảng tính tới hết ngày {openFrom - 1}. Ngày {openFrom} mới có giờ vào nên chưa tính.
        </p>
      )}
      {isComputed && updatedAt && <ComputedNotice updatedAt={updatedAt} lastDay={openFrom - 1} />}
      {shown && <ProvisionalNotice status={shown.status} hasTotals={shown.has_totals} updatedAt={shown.uploaded_at} />}
      {all.length === 0 ? (
        <EmptyState
          icon={Table2}
          title={isDraft ? "Không có bản nháp của tháng này" : TEXT[kind].empty}
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 p-3 sm:p-4">
            <CompanyTimesheetFilters
              basePath={basePath}
              q={q}
              departmentId={departmentId}
              teamId={teamId}
              section={section}
              unlinkedOnly={unlinkedOnly}
              diligence={isAttendance ? null : diligence}
              departments={departments}
              teams={teams}
              sections={sections}
              pageSize={controls.pageSize}
              month={month ?? ""}
              isDraft={isDraft}
              view={isDailyView ? "cong" : undefined}
            />
          </div>
          {rows.length === 0 ? (
            <EmptyState variant="inline" title="Không tìm thấy nhân viên phù hợp." />
          ) : isDailyView ? (
            <SheetMonthTable
              view={workedView(pageRows, rows.map((row) => row.worked), month ?? "", holidays, (controls.page - 1) * controls.pageSize)}
              label="Bảng công từng ngày"
              showLines={false}
            />
          ) : isAttendance ? (
            <CompanyAttendanceTable
              rows={pageRows}
              month={month ?? ""}
              lastDay={lastDay}
              detailPath={isDraft ? "/timesheet/row" : "/timesheet/attendance"}
            />
          ) : (
            <CompanyTimesheetTable rows={pageRows} detailPath={isComputed ? "/timesheet/attendance" : "/timesheet/row"} />
          )}
          <PaginationControls
            basePath={basePath}
            params={filterParams}
            {...controls}
          />
        </section>
      )}
    </main>
  );
}
