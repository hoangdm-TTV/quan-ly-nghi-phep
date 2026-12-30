import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import AttendanceCalendar from "@/components/timesheet/attendance-calendar";
import WorkedMonthSection from "@/components/timesheet/worked-month-section";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import { buttonClassName } from "@/components/ui/button";
import { requireAuth } from "@/lib/auth/permissions";
import { getHourlyDeductions } from "@/lib/hourly-checks/deductions";
import { formatDateTimeVN } from "@/lib/date-time";
import { getAttendanceRow, getCompanyAttendance } from "@/lib/timesheet/attendance";
import { holidayDays } from "@/lib/timesheet/check";
import { monthLabel } from "@/lib/timesheet/month";
import { getOutings } from "@/lib/timesheet/outings";
import { openDayOf, workedMonth } from "@/lib/timesheet/work-rules";
import { isUuid } from "@/lib/validation/uuid";

export const metadata = { title: "Chi tiết chấm công" };

export default async function AttendanceRowPage(props: { params: Promise<{ rowId: string }> }) {
  const user = await requireAuth();
  const { rowId } = await props.params;
  const row = isUuid(rowId) ? await getAttendanceRow(user, rowId) : null;
  if (!row) notFound();
  // Ngày lễ và ngày đang chấm dở nhận ra theo số đông nên cần cả công ty.
  const [company, outings] = await Promise.all([
    getCompanyAttendance(row.month),
    row.user_id ? getOutings(row.month, row.user_id) : undefined,
  ]);
  const deductions = await getHourlyDeductions(company, row.month, outings);
  const worked = workedMonth(row, row.month, holidayDays(company), {
    openFrom: openDayOf(company),
    outings: outings?.get(row.user_id ?? ""),
    deductions: deductions.get(row.id),
  });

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
      <WorkedMonthSection month={row.month} section={row.section} worked={worked} />
      <AttendanceCalendar month={row.month} days={row.days} />
    </main>
  );
}
