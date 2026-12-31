import { redirect } from "next/navigation";
import ReminderSettingsForm from "@/components/admin/reminders/reminder-settings-form";
import { canManageHr } from "@/lib/auth/admin-account";
import { requireAuth } from "@/lib/auth/permissions";
import { canSendReminders } from "@/lib/notifications/reminder-settings/rules";
import { getReminderSettings } from "@/lib/notifications/reminder-settings/store";

export const metadata = { title: "Nhắc đơn chờ" };

export default async function RemindersPage() {
  const user = await requireAuth();
  if (!canManageHr(user)) redirect("/");
  const { enabled, hour, updatedAt, updatedByName } = await getReminderSettings();

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <header className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
        <h1 className="text-xl font-black text-slate-900 sm:text-2xl">Nhắc đơn chờ</h1>
        <p className="mt-1 text-sm text-slate-600">
          Đơn chờ duyệt hoặc chờ xác nhận đã về quá 24 giờ thì ứng dụng nhắc người xử lý, mỗi đơn một lần mỗi ngày.
        </p>
        {updatedAt && (
          <p className="mt-2 text-xs text-slate-500">
            Sửa lần cuối lúc {updatedAt}
            {updatedByName && ` bởi ${updatedByName}`}
          </p>
        )}
      </header>
      {!canSendReminders() && (
        <p role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          Máy chủ này không tự nhắc đơn vì <code>REMINDER_HOUR</code> trong <code>.env</code> đang trống. Cài đặt bên dưới
          vẫn lưu được nhưng chưa có tác dụng.
        </p>
      )}
      <ReminderSettingsForm enabled={enabled} hour={hour} />
    </div>
  );
}
