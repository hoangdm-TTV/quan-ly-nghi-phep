import Link from "next/link";
import { redirect } from "next/navigation";
import EmptyState from "@/components/shared/empty-state";
import StatusBadge from "@/components/shared/status-badge";
import IssueList from "@/components/timesheet/issue-list";
import { companyMonthPath } from "@/components/timesheet/company-month-view";
import PositionGapCard from "@/components/timesheet/position-gap-card";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import SyncCard from "@/components/timesheet/sync-card";
import { DeleteTimesheetButton, PublishTimesheetButton } from "@/components/timesheet/timesheet-actions";
import TimesheetUploadForm from "@/components/timesheet/upload-form";
import { buttonClassName } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { formatDateTimeVN } from "@/lib/date-time";
import { monthLabel } from "@/lib/timesheet/month";
import { getPositionGaps } from "@/lib/timesheet/position-gaps";
import { getTimesheetSummaries, type TimesheetSummary } from "@/lib/timesheet/queries";
import { getTimesheetSync } from "@/lib/timesheet/sync";

export const metadata = { title: "Quản lý bảng công" };

const cardClassName = "rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6";

/** 12 tháng gần nhất tính đến hôm nay, tháng hiện tại đứng đầu. */
function recentMonths(today: string) {
  const [year, month] = today.split("-").map(Number);
  return Array.from({ length: 12 }, (_, index) => {
    const value = new Date(Date.UTC(year, month - 1 - index, 1)).toISOString().slice(0, 7);
    return { value, label: monthLabel(value) };
  });
}

/** Bản chưa chốt: bản nháp tải tay, hoặc bản tạm tính đồng bộ từ Google Sheet. */
function OpenSheetCard({ sheet, replaces }: { sheet: TimesheetSummary; replaces: boolean }) {
  const label = monthLabel(sheet.month);
  const isDraft = sheet.status === "DRAFT";
  const unlinked = sheet.row_count - sheet.linked_count;
  return (
    <section className={`${cardClassName} space-y-4`}>
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="text-base font-bold text-slate-900">{label}</h2>
          <StatusBadge label={isDraft ? "Bản nháp" : "Tạm tính"} tone="warning" />
        </div>
        <p className="mt-1 break-words text-xs text-slate-500">
          {sheet.file_name} · sheet “{sheet.sheet_name}” · {isDraft ? `${sheet.uploader_name ?? "—"} tải lên lúc` : "đồng bộ lúc"}{" "}
          {formatDateTimeVN(sheet.uploaded_at)}
        </p>
        <p className="mt-2 text-sm text-slate-700">
          <strong>{sheet.row_count}</strong> người, <strong>{sheet.linked_count}</strong> đã gắn tài khoản
          {unlinked > 0 && <>, <strong className="text-amber-800">{unlinked}</strong> chưa gắn được</>}.
        </p>
      </div>
      {!sheet.has_totals && (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
          File tháng này mới có giờ chấm công, chưa tổng hợp số công. Nên đợi có số công rồi mới chốt.
        </p>
      )}
      {sheet.issues.length > 0 ? (
        // Nhiều tháng cùng mở thì trang rất dài: chỉ bản nháp vừa tải lên mới mở sẵn.
        <details open={isDraft} className="rounded-xl border border-slate-200">
          <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 text-sm font-semibold text-slate-800">
            <span className="min-w-0">Điểm cần kiểm tra</span>
            <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold text-amber-950">{sheet.issues.length}</span>
          </summary>
          <div className="border-t border-slate-200 p-3">
            <IssueList issues={sheet.issues} />
          </div>
        </details>
      ) : (
        <IssueList issues={sheet.issues} />
      )}
      <div className="flex flex-wrap items-start gap-2">
        <PublishTimesheetButton id={sheet.id} label={label} unlinked={unlinked} replaces={replaces} />
        <Link href={`${companyMonthPath(sheet.has_totals)}?month=${sheet.month}${isDraft ? "&draft=1" : ""}`} className={buttonClassName({ variant: "secondary" })}>
          Xem chi tiết
        </Link>
        <DeleteTimesheetButton id={sheet.id} label={label} isDraft={isDraft} />
      </div>
    </section>
  );
}

export default async function TimesheetImportPage() {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) redirect("/");

  const [summaries, sync, positionGaps] = await Promise.all([
    getTimesheetSummaries(), getTimesheetSync(), getPositionGaps(),
  ]);
  const open = summaries.filter((item) => item.status !== "PUBLISHED");
  const published = summaries.filter((item) => item.status === "PUBLISHED");
  const visibleMonths = new Set(summaries.filter((item) => item.status !== "DRAFT").map((item) => item.month));

  return (
    <main className="mx-auto max-w-4xl space-y-4">
      <TimesheetPageHeader
        title="Quản lý bảng công"
        description="Bảng công đồng bộ hằng ngày hiện dạng Tạm tính, tới khi bạn chốt công."
      />
      <SyncCard sync={sync} />
      <PositionGapCard gaps={positionGaps} />
      {open.map((sheet) => (
        <OpenSheetCard
          key={sheet.id}
          sheet={sheet}
          replaces={sheet.status === "DRAFT" && visibleMonths.has(sheet.month)}
        />
      ))}
      <section className={cardClassName}>
        <h2 className="mb-3 text-base font-bold text-slate-900">Tải file bằng tay</h2>
        <TimesheetUploadForm months={recentMonths(getVietnamCurrentDate())} />
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Ứng dụng chỉ đọc sheet của tháng đã chọn (ví dụ “Tháng 11.2026”), không lưu file và không đọc các sheet khác.
          Tải lại cùng tháng sẽ thay bản nháp cũ. File còn giờ vào/ra thì giờ đó được giữ ngay vào
          Dữ liệu chấm công, chỉ điền chỗ còn thiếu.
        </p>
      </section>
      <section className={cardClassName}>
        <h2 className="text-base font-bold text-slate-900">Đã chốt</h2>
        {published.length === 0 ? (
          <EmptyState variant="box" className="mt-3" title="Chưa chốt tháng nào." />
        ) : (
          <ul className="mt-2 divide-y divide-slate-100">
            {published.map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link href={`${companyMonthPath(item.has_totals)}?month=${item.month}`} className="font-semibold text-emerald-800 hover:underline">
                    {monthLabel(item.month)}
                  </Link>
                  <p className="text-xs text-slate-500">
                    {item.linked_count}/{item.row_count} người đã gắn tài khoản
                    {item.published_at && ` · chốt lúc ${formatDateTimeVN(item.published_at)}`}
                  </p>
                </div>
                <DeleteTimesheetButton id={item.id} label={monthLabel(item.month)} isDraft={false} size="sm" />
              </li>
            ))}
          </ul>
        )}
      </section>
    </main>
  );
}
