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
import { requireAuth } from "@/lib/auth/permissions";
import { canManageTimesheets, canViewCompanyTimesheets } from "@/lib/auth/roles";
import { filterCompanyRows, sectionOptions } from "@/lib/timesheet/company-filter";
import { monthLabel, validMonth } from "@/lib/timesheet/month";
import { getCompanyTimesheet, getVisibleTimesheets } from "@/lib/timesheet/queries";

export const metadata = { title: "Bảng công công ty" };

const PAGE_SIZES = [10, 20, 50];
const DEFAULT_PAGE_SIZE = 20;

export default async function CompanyTimesheetPage(props: {
  searchParams?: Promise<{
    month?: string;
    draft?: string;
    q?: string;
    section?: string;
    account?: string;
    page?: string;
    pageSize?: string;
  }>;
}) {
  const user = await requireAuth();
  if (!canViewCompanyTimesheets(user)) redirect("/timesheet/mine");

  const searchParams = (await props.searchParams) ?? {};
  const requested = validMonth(searchParams.month);
  const isDraft = searchParams.draft === "1" && Boolean(requested) && canManageTimesheets(user);
  const visible = await getVisibleTimesheets();
  const months = visible.map((item) => item.month);
  const month = isDraft || (requested && months.includes(requested)) ? requested : months[0];
  const q = typeof searchParams.q === "string" ? searchParams.q.trim().slice(0, 100) : "";

  const all = month ? await getCompanyTimesheet(month, isDraft) : [];
  const sections = sectionOptions(all);
  const section = sections.find((item) => item.id === searchParams.section)?.id ?? "";
  const unlinkedOnly = searchParams.account === "none";
  const rows = filterCompanyRows(all, { q, section, unlinkedOnly });

  const requestedPageSize = Number(searchParams.pageSize);
  const pageSize = PAGE_SIZES.includes(requestedPageSize) ? requestedPageSize : DEFAULT_PAGE_SIZE;
  const lastPage = Math.max(1, Math.ceil(rows.length / pageSize));
  const requestedPage = Number(searchParams.page);
  const page = Number.isInteger(requestedPage) && requestedPage > 0 ? Math.min(requestedPage, lastPage) : 1;
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

  // File chưa có số tổng: hiện giờ vào/ra tới ngày cuối cùng đã có dữ liệu.
  const hasTotals = all.some((row) => row.totals);
  const lastDay = Math.max(0, ...all.map((row) => (row.days ?? []).findLastIndex((cells) => cells.some(Boolean)) + 1));

  const shown = isDraft ? undefined : visible.find((item) => item.month === month);

  const filterParams = {
    month,
    draft: isDraft ? "1" : undefined,
    q,
    section,
    account: unlinkedOnly ? "none" : undefined,
  };
  /** Đổi tháng vẫn giữ bộ lọc đang chọn. */
  const monthHref = (value: string) => {
    const params = new URLSearchParams({ month: value, pageSize: String(pageSize) });
    if (q) params.set("q", q);
    if (section) params.set("section", section);
    if (unlinkedOnly) params.set("account", "none");
    return `/timesheet/company?${params}`;
  };

  return (
    <main className="mx-auto max-w-7xl space-y-4">
      <TimesheetPageHeader
        title={isDraft && month ? `Bản nháp ${monthLabel(month)}` : "Bảng công công ty"}
        description={isDraft ? "Chưa chốt, nhân viên chưa xem được." : "Bấm vào tên để xem công từng ngày."}
      />
      {!isDraft && month && (
        <MonthLinks months={months} selected={month} hrefFor={monthHref} />
      )}
      {shown && <ProvisionalNotice status={shown.status} updatedAt={shown.uploaded_at} />}
      {all.length > 0 && !hasTotals && (
        <p className="rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          File tháng này chưa có số tổng (Ngày công, Ca ngày, TCN…) nên bảng hiện giờ vào/ra từng ngày. Khi Kế toán
          điền số tổng cho từ nửa số người trở lên, lần đồng bộ sau sẽ hiện số công.
        </p>
      )}
      {all.length === 0 ? (
        <EmptyState
          icon={Table2}
          title={isDraft ? "Không có bản nháp của tháng này" : "Chưa có bảng công nào"}
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 p-3 sm:p-4">
            <CompanyTimesheetFilters
              q={q}
              section={section}
              unlinkedOnly={unlinkedOnly}
              sections={sections}
              pageSize={pageSize}
              month={month ?? ""}
              isDraft={isDraft}
            />
          </div>
          {rows.length === 0 ? (
            <EmptyState variant="inline" title="Không tìm thấy nhân viên phù hợp." />
          ) : hasTotals ? (
            <CompanyTimesheetTable rows={pageRows} />
          ) : (
            <CompanyAttendanceTable rows={pageRows} month={month ?? ""} lastDay={lastDay} />
          )}
          <PaginationControls
            basePath="/timesheet/company"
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
