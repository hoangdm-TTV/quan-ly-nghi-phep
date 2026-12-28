import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AttendanceCalendar from "@/components/timesheet/attendance-calendar";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import { buttonClassName } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth/permissions";
import { formatDateTimeVN } from "@/lib/date-time";
import { getAttendanceRow } from "@/lib/timesheet/attendance";
import { monthLabel } from "@/lib/timesheet/month";
import { isUuid } from "@/lib/validation/uuid";

export const metadata = { title: "Chi tiết chấm công" };

export default async function AttendanceRowPage(props: { params: Promise<{ rowId: string }> }) {
  const user = await requireAuth();
  const { rowId } = await props.params;
  const row = isUuid(rowId) ? await getAttendanceRow(user, rowId) : null;
  if (!row) notFound();

  return (
    <main className="mx-auto max-w-4xl space-y-4">
      <Link href={`/timesheet/attendance?month=${row.month}`} className={buttonClassName({ variant: "secondary", size: "sm" })}>
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden />
        Quay lại
      </Link>
      <TimesheetPageHeader
        title={`Chấm công ${monthLabel(row.month)}`}
        description={`${[row.employee_name, row.employee_code, row.section].filter(Boolean).join(" · ")}. Cập nhật lúc ${formatDateTimeVN(row.updated_at)}.`}
      />
      <AttendanceCalendar month={row.month} days={row.days} />
    </main>
  );
}
