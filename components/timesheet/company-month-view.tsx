import { redirect } from "next/navigation";
import { Table2 } from "lucide-react";
import EmptyState from "@/components/shared/empty-state";
import PaginationControls from "@/components/shared/pagination-controls";
import CompanyAttendanceTable from "@/components/timesheet/company-attendance-table";
import CompanyTimesheetFilters from "@/components/timesheet/company-filters";
import CompanyTimesheetTable from "@/components/timesheet/company-table";
import MonthLinks from "@/components/timesheet/month-links";
import ProvisionalNotice from "@/components/timesheet/provisional-notice";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import { formatDateTimeVN, formatNumber } from "@/lib/date-time";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { getAttendanceMonths, getCompanyAttendance } from "@/lib/timesheet/attendance";
import { filterCompanyRows, orgOptions, sectionOptions } from "@/lib/timesheet/company-filter";
import { DILIGENCE_BONUS, MAX_HOURS_OFF, monthlyHoursOff, type DiligenceFilter } from "@/lib/timesheet/diligence";
import { monthLabel, validMonth } from "@/lib/timesheet/month";
import { getCompanyTimesheet, getVisibleTimesheets } from "@/lib/timesheet/queries";

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

/** "company": số công đã tổng hợp. "attendance": giờ chấm công vào/ra. */
export type CompanyMonthKind = "company" | "attendance";

const TEXT = {
  company: { title: "Bảng công công ty", draft: "Bản nháp bảng công", empty: "Chưa có tháng nào đã tổng hợp số công" },
  attendance: { title: "Dữ liệu chấm công", draft: "Bản nháp chấm công", empty: "Chưa có tháng nào có giờ chấm công" },
};

export const companyMonthPath = (hasTotals: boolean) => `/timesheet/${hasTotals ? "company" : "attendance"}`;

export type CompanyMonthSearchParams = Promise<{
  month?: string;
  draft?: string;
  q?: string;
  departmentId?: string;
  teamId?: string;
  section?: string;
  account?: string;
  diligence?: string;
  page?: string;
  pageSize?: string;
}>;

/** Trang một tháng của cả công ty. Tháng chỉ có loại dữ liệu kia thì chuyển sang trang kia. */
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
  const months = monthsOf(isAttendance ? attendance : withTotals);
  const otherMonths = monthsOf(isAttendance ? withTotals : attendance);
  if (!isDraft && requested && !months.includes(requested) && otherMonths.includes(requested)) {
    redirect(`${companyMonthPath(isAttendance)}?month=${requested}`);
  }
  const month = isDraft || (requested && months.includes(requested)) ? requested : months[0];
  const q = typeof searchParams.q === "string" ? searchParams.q.trim().slice(0, 100) : "";

  const readRows = () => (isAttendance && !isDraft ? getCompanyAttendance(month!) : getCompanyTimesheet(month!, isDraft));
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
  const hoursOff = isAttendance || !month ? [] : monthlyHoursOff(all, month);
  const rows = filterCompanyRows(
    all.map((row, index) => ({ ...row, hoursOff: hoursOff[index] ?? null })),
    { q, departmentId, teamId, section, unlinkedOnly, diligence },
  );

  const requestedPageSize = Number(searchParams.pageSize);
  const pageSize = PAGE_SIZES.includes(requestedPageSize) ? requestedPageSize : DEFAULT_PAGE_SIZE;
  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const requestedPage = Number(searchParams.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, lastPage) : 1;
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

  // Giờ vào/ra chỉ hiện tới ngày cuối cùng đã có dữ liệu.
  const lastDay = Math.max(0, ...all.map((row) => row.days.findLastIndex((cells) => cells.some(Boolean)) + 1));

  const shown = isDraft || isAttendance ? undefined : withTotals.find((item) => item.month === month);
  const updatedAt = attendance.find((item) => item.month === month)?.updated_at;

  const filterParams = {
    month,
    draft: isDraft ? "1" : undefined,
    q,
    departmentId,
    teamId,
    section,
    account: unlinkedOnly ? "none" : undefined,
    diligence: diligence || undefined,
  };
  /** Đổi tháng vẫn giữ bộ lọc đang chọn. */
  const monthHref = (value: string) => {
    const params = new URLSearchParams({ month: value, pageSize: String(pageSize) });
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
            ? `Giờ vào/ra từng ngày, chưa phải số công. Vẫn được giữ khi file đã đổi sang số công.${
                !isDraft && updatedAt ? ` Cập nhật lúc ${formatDateTimeVN(updatedAt)}.` : ""
              }`
            : `Bấm vào tên để xem công từng ngày. Cả tháng nghỉ không quá ${MAX_HOURS_OFF} giờ thì được ${formatNumber(DILIGENCE_BONUS)} đ chuyên cần.`
        }
      />
      {!isDraft && month && (
        <MonthLinks months={months} selected={month} hrefs={months.map(monthHref)} />
      )}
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
              pageSize={pageSize}
              month={month ?? ""}
              isDraft={isDraft}
            />
          </div>
          {rows.length === 0 ? (
            <EmptyState variant="inline" title="Không tìm thấy nhân viên phù hợp." />
          ) : isAttendance ? (
            <CompanyAttendanceTable rows={pageRows} month={month ?? ""} lastDay={lastDay} detailPath={isDraft ? "/timesheet/row" : "/timesheet/attendance"} />
          ) : (
            <CompanyTimesheetTable rows={pageRows} />
          )}
          <PaginationControls
            basePath={basePath}
            params={filterParams}
            page={page}
            pageSize={pageSize}
            total={rows.length}
            hasNext={page < lastPage}
          />
        </section>
      )}
    </main>
  );
}
