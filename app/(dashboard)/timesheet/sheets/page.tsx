import { redirect } from "next/navigation";
import { FileSpreadsheet } from "lucide-react";
import EmptyState from "@/components/shared/empty-state";
import { paginate, parsePageRequest } from "@/lib/pagination";
import PaginationControls from "@/components/shared/pagination-controls";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import SheetMonthTable from "@/components/timesheet/sheet-month-table";
import SheetTabFilters from "@/components/timesheet/sheet-tab-filters";
import SheetTabTable from "@/components/timesheet/sheet-tab-table";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { formatDateTimeVN } from "@/lib/date-time";
import { monthView } from "@/lib/timesheet/month-view";
import { tabBlocks } from "@/lib/timesheet/tab-view";
import { getSheetTabRows, getSheetTabs } from "@/lib/timesheet/tabs";

export const metadata = { title: "Dữ liệu Google Sheet" };


export default async function SheetTabsPage(props: {
  searchParams?: Promise<{ tab?: string; q?: string; page?: string; pageSize?: string }>;
}) {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) redirect("/");

  const searchParams = (await props.searchParams) ?? {};
  const tabs = await getSheetTabs();
  const tab =
    tabs.find((item) => item.name === searchParams.tab) ?? tabs.find((item) => !item.hidden) ?? tabs[0];
  const q = typeof searchParams.q === "string" ? searchParams.q.trim().slice(0, 100) : "";
  const blocks = tab ? tabBlocks(await getSheetTabRows(tab.name), q) : [];

  const { items: pageBlocks, controls } = paginate(blocks, parsePageRequest(searchParams));
  const month = tab ? monthView(pageBlocks) : null;

  return (
    <main className="mx-auto max-w-7xl space-y-4">
      <TimesheetPageHeader
        title="Dữ liệu Google Sheet"
        description={
          tab
            ? `Bản sao mọi sheet trong file, cập nhật lúc ${formatDateTimeVN(tab.synced_at)}. Muốn sửa thì sửa trên Google Sheet.`
            : "Bản sao mọi sheet trong file bảng công."
        }
      />
      {!tab ? (
        <EmptyState icon={FileSpreadsheet} title="Chưa đồng bộ lần nào" />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          <div className="border-b border-slate-200 p-3 sm:p-4">
            <SheetTabFilters tab={tab.name} tabs={tabs} q={q} pageSize={controls.pageSize} />
          </div>
          {blocks.length === 0 ? (
            <EmptyState variant="inline" title={q ? "Không tìm thấy dòng nào phù hợp." : "Sheet này đang trống."} />
          ) : month ? (
            <SheetMonthTable view={month} />
          ) : (
            <SheetTabTable blocks={pageBlocks} />
          )}
          <PaginationControls
            basePath="/timesheet/sheets"
            params={{ tab: tab.name, q }}
            {...controls}
          />
        </section>
      )}
    </main>
  );
}
