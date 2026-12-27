import { Table2 } from "lucide-react";
import EmptyState from "@/components/shared/empty-state";
import MonthLinks from "@/components/timesheet/month-links";
import ProvisionalNotice from "@/components/timesheet/provisional-notice";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import TimesheetDetailView from "@/components/timesheet/timesheet-detail";
import { requireAuth } from "@/lib/auth/permissions";
import { validMonth } from "@/lib/timesheet/month";
import { getMyTimesheet, getMyTimesheetMonths } from "@/lib/timesheet/queries";

export const metadata = { title: "Công của tôi" };

export default async function MyTimesheetPage(props: { searchParams?: Promise<{ month?: string }> }) {
  const user = await requireAuth();
  const requested = validMonth((await props.searchParams)?.month);
  const months = await getMyTimesheetMonths(user.id);
  const month = requested && months.includes(requested) ? requested : months[0];
  const sheet = month ? await getMyTimesheet(user.id, month) : null;

  return (
    <main className="mx-auto max-w-4xl space-y-4">
      <TimesheetPageHeader
        title="Công của tôi"
        description="Kế toán và Giám đốc cũng xem được trang này. Thấy sai thì báo Kế toán."
      />
      {sheet ? (
        <>
          <MonthLinks months={months} selected={sheet.month} hrefFor={(value) => `/timesheet/mine?month=${value}`} />
          <ProvisionalNotice status={sheet.status} updatedAt={sheet.uploaded_at} />
          <TimesheetDetailView sheet={sheet} />
        </>
      ) : (
        <EmptyState
          icon={Table2}
          title="Chưa có bảng công"
          description="Chưa có dữ liệu, hoặc mã nhân viên của bạn chưa khớp với bảng công. Hãy hỏi Kế toán."
        />
      )}
    </main>
  );
}
