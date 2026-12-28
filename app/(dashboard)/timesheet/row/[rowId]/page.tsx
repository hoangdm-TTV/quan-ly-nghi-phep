import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import StatusBadge from "@/components/shared/status-badge";
import AttendanceCalendar from "@/components/timesheet/attendance-calendar";
import { companyMonthPath } from "@/components/timesheet/company-month-view";
import ProvisionalNotice from "@/components/timesheet/provisional-notice";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import TimesheetDetailView from "@/components/timesheet/timesheet-detail";
import { buttonClassName } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth/permissions";
import { findAttendance } from "@/lib/timesheet/attendance";
import { monthLabel } from "@/lib/timesheet/month";
import { getTimesheetRow } from "@/lib/timesheet/queries";
import { isUuid } from "@/lib/validation/uuid";

export const metadata = { title: "Chi tiết công" };

export default async function TimesheetRowPage(props: { params: Promise<{ rowId: string }> }) {
  const user = await requireAuth();
  const { rowId } = await props.params;
  const sheet = isUuid(rowId) ? await getTimesheetRow(user, rowId) : null;
  if (!sheet) notFound();

  const isDraft = sheet.status === "DRAFT";
  const hasTotals = Boolean(sheet.totals);
  // Có số công thì hiện thêm giờ vào/ra bên dưới để đối chiếu.
  const attendance = hasTotals ? await findAttendance(sheet) : null;
  const backHref = `${companyMonthPath(hasTotals)}?month=${sheet.month}${isDraft ? "&draft=1" : ""}`;

  return (
    <main className="mx-auto max-w-4xl space-y-4">
      <Link href={backHref} className={buttonClassName({ variant: "secondary", size: "sm" })}>
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Quay lại
      </Link>
      <TimesheetPageHeader
        title={`${hasTotals ? "Bảng công" : "Chấm công"} ${monthLabel(sheet.month)}`}
        description={
          isDraft ? (
            <StatusBadge label="Bản nháp" tone="warning" />
          ) : sheet.status === "PUBLISHED" ? (
            "Đã chốt."
          ) : (
            "Đồng bộ hằng ngày từ bảng công của Kế toán."
          )
        }
      />
      <ProvisionalNotice status={sheet.status} hasTotals={hasTotals} updatedAt={sheet.uploaded_at} />
      <TimesheetDetailView sheet={sheet} />
      {attendance && <AttendanceCalendar month={attendance.month} days={attendance.days} />}
    </main>
  );
}
