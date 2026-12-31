"use client";

import { useActionState } from "react";
import Feedback from "@/components/admin/hr/feedback";
import { keepFormValues } from "@/components/shared/form-error-alert";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { saveReminderSettingsAction } from "@/lib/notifications/reminder-settings/actions";
import { LAST_REMINDER_HOUR, type ReminderSettings } from "@/lib/notifications/reminder-settings/rules";

const HOURS = Array.from({ length: LAST_REMINDER_HOUR }, (_, hour) => hour);

export default function ReminderSettingsForm({ enabled, hour }: ReminderSettings) {
  const [state, action] = useActionState(saveReminderSettingsAction, {});
  return (
    <form
      // key: các ô không điều khiển, dựng lại khi cài đặt đã lưu thay đổi.
      key={`${enabled}-${hour}`}
      ref={keepFormValues}
      action={action}
      className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5"
    >
      {/* Bọc riêng: React chèn ô ẩn vào đầu form, space-y đặt ở form sẽ thừa khoảng trống phía trên. */}
      <div className="space-y-4">
        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-slate-800">
          <input type="checkbox" name="enabled" defaultChecked={enabled} className="h-5 w-5 shrink-0 accent-emerald-700" />
          Tự nhắc đơn chờ quá 24 giờ mỗi ngày
        </label>
        <div className="sm:max-w-xs">
          <label htmlFor="reminder-hour" className="mb-1 block text-xs font-semibold text-slate-700">
            Giờ nhắc (giờ Việt Nam)
          </label>
          <select
            id="reminder-hour"
            name="hour"
            defaultValue={hour}
            className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base text-slate-800 mouse:min-h-10 mouse:text-sm"
          >
            {HOURS.map((value) => (
              <option key={value} value={value}>{`${String(value).padStart(2, "0")}:00`}</option>
            ))}
          </select>
        </div>
        <ul className="list-disc space-y-1 pl-5 text-sm text-slate-600">
          <li>Có hiệu lực ngay. Thông báo gửi trong khoảng 5 phút đầu của giờ đã chọn.</li>
          <li>Chọn giờ đã qua mà hôm nay chưa nhắc thì ứng dụng nhắc trong vài phút tới; từ {LAST_REMINDER_HOUR} giờ thì để hôm sau.</li>
          <li>Hôm nay đã nhắc rồi thì giờ mới áp dụng từ ngày mai.</li>
        </ul>
        <div>
          <PendingSubmitButton className="w-full sm:w-auto">Lưu cài đặt</PendingSubmitButton>
          <Feedback state={state} />
        </div>
      </div>
    </form>
  );
}
