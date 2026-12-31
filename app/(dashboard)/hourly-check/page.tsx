import { Camera } from "lucide-react";
import CheckPanel from "@/components/hourly-checks/check-panel";
import HourSlots from "@/components/hourly-checks/hour-slots";
import PhotoConsentForm from "@/components/photos/consent-form";
import PhotoNotice from "@/components/photos/photo-notice";
import EmptyState from "@/components/shared/empty-state";
import TimesheetPageHeader from "@/components/timesheet/page-header";
import { requireAuth } from "@/lib/auth/permissions";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { addDays, formatDateVN, formatIsoDateVN } from "@/lib/date-time";
import { getHourlyChecks, getOwnHourlyMember } from "@/lib/hourly-checks/queries";
import { toSlotCheck } from "@/lib/hourly-checks/slot-view";
import { getPhotoConsent } from "@/lib/photos/queries";

export const metadata = { title: "Chấm công theo giờ" };

/** Số ngày trước hôm nay còn hiện để người chấm xem lại. */
const HISTORY_DAYS = 7;

export default async function HourlyCheckPage() {
  const user = await requireAuth();
  const today = getVietnamCurrentDate();
  const [member, checks, agreedAt] = await Promise.all([
    getOwnHourlyMember(user.id),
    getHourlyChecks(addDays(today, -HISTORY_DAYS), today, user.id),
    getPhotoConsent(user.id),
  ]);
  const header = <TimesheetPageHeader title="Chấm công theo giờ" description="Mỗi giờ chấm một lần bằng ảnh có giờ và vị trí." />;
  if (!member || member.starts_on > today) {
    return (
      <main className="mx-auto max-w-3xl space-y-4">
        {header}
        <EmptyState
          icon={Camera}
          title={member ? `Bắt đầu chấm từ ngày ${formatIsoDateVN(member.starts_on)}` : "Bạn không phải chấm công theo giờ"}
          description={member ? undefined : "Nếu bạn thuộc Bảo vệ, Lễ tân hoặc phòng quản lý, hãy báo Admin thêm bạn vào danh sách."}
        />
      </main>
    );
  }
  const todayChecks = checks.filter((check) => check.work_date === today);
  const pastDates = [...new Set(checks.map((check) => check.work_date))].filter((date) => date !== today);
  return (
    <main className="mx-auto max-w-3xl space-y-4">
      {header}
      {agreedAt ? (
        <CheckPanel
          name={user.full_name}
          requiredHours={member.required_hours}
          checkedHours={todayChecks.map((check) => check.hour)}
          serverNow={Date.now()}
        />
      ) : (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
          <h2 className="font-bold text-slate-900">Đọc trước khi chấm công bằng ảnh</h2>
          <PhotoConsentForm />
        </section>
      )}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <h2 className="mb-3 font-bold text-slate-900">Hôm nay</h2>
        <HourSlots requiredHours={member.required_hours} checks={todayChecks.map(toSlotCheck)} />
      </section>
      {pastDates.length > 0 && (
        <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
          <h2 className="font-bold text-slate-900">Những ngày trước</h2>
          {pastDates.map((date) => (
            <div key={date}>
              <h3 className="mb-2 text-sm font-semibold text-slate-700">{formatIsoDateVN(date)}</h3>
              <HourSlots requiredHours={[]} checks={checks.filter((check) => check.work_date === date).map(toSlotCheck)} />
            </div>
          ))}
        </section>
      )}
      {agreedAt && (
        <details className="rounded-2xl border border-slate-200 bg-white px-4 py-2 shadow-xs sm:px-6">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold text-brand mouse:min-h-8">
            Ảnh và vị trí của bạn được dùng thế nào
          </summary>
          <div className="space-y-3 pb-3 pt-1">
            <PhotoNotice />
            <p className="text-sm text-slate-500">Bạn đã đồng ý ngày {formatDateVN(agreedAt)}.</p>
          </div>
        </details>
      )}
    </main>
  );
}
