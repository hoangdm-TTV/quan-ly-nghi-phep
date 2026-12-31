import { redirect } from "next/navigation";
import DayDateForm from "@/components/hourly-checks/day-date-form";
import HourlyDayView from "@/components/hourly-checks/day-view";
import HourlyMemberList from "@/components/hourly-checks/member-list";
import PhotoHoldList from "@/components/photos/hold-list";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import ViewLinks from "@/components/timesheet/view-links";
import { requireAuth } from "@/lib/auth/permissions";
import { canAccessTimesheets } from "@/lib/auth/roles";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { parsePageRequest } from "@/lib/pagination";
import { validDate } from "@/lib/validation/date";

export const metadata = { title: "Kiểm tra chấm công theo giờ" };

export default async function HourlyAdminPage(props: {
  searchParams: Promise<{ date?: string; view?: string; page?: string; pageSize?: string }>;
}) {
  const user = await requireAuth();
  if (!canAccessTimesheets(user)) redirect("/");
  const searchParams = await props.searchParams;
  const today = getVietnamCurrentDate();
  const requested = typeof searchParams.date === "string" ? validDate(searchParams.date) : undefined;
  const date = requested && requested <= today ? requested : today;
  const view = searchParams.view === "members" || searchParams.view === "holds" ? searchParams.view : "day";
  const page = parsePageRequest(searchParams);
  return (
    <main className="mx-auto max-w-5xl space-y-4">
      <TimesheetPageHeader
        title="Chấm công theo giờ"
        description="Ảnh chấm từng giờ của Bảo vệ, Lễ tân và phòng quản lý. Số giờ trừ được tính vào công tạm tính."
      />
      <ViewLinks
        links={[
          { label: "Theo ngày", href: "/timesheet/hourly", isCurrent: view === "day" },
          { label: "Danh sách áp dụng", href: "/timesheet/hourly?view=members", isCurrent: view === "members" },
          { label: "Giữ ảnh", href: "/timesheet/hourly?view=holds", isCurrent: view === "holds" },
        ]}
      />
      {view === "members" && <HourlyMemberList today={today} page={page} />}
      {view === "holds" && <PhotoHoldList page={page} />}
      {view === "day" && (
        <>
          <DayDateForm date={date} max={today} />
          <HourlyDayView key={date} date={date} page={page} />
        </>
      )}
    </main>
  );
}
