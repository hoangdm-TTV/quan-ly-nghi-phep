"use client";

import { useActionState } from "react";
import { RefreshCw } from "lucide-react";
import PendingSubmitButton from "@/components/shared/pending-submit-button";
import { saveTimesheetSyncAction, syncTimesheetNowAction } from "@/lib/timesheet/actions";
import ActionMessage from "./action-message";

const controlClassName =
  "min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-brand";
const labelClassName = "mb-1.5 block text-xs font-bold text-slate-700";

export function SyncNowButton() {
  const [state, formAction] = useActionState(syncTimesheetNowAction, null);
  return (
    <form action={formAction} className="flex flex-col items-start gap-2">
      <PendingSubmitButton variant="secondary" icon={RefreshCw} pendingLabel="Đang đồng bộ...">
        Đồng bộ ngay
      </PendingSubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}

export function SyncSettingsForm({
  enabled,
  link,
  runTime,
}: {
  enabled: boolean;
  link: string;
  runTime: string;
}) {
  const [state, formAction] = useActionState(saveTimesheetSyncAction, null);
  return (
    // key: React đưa ô nhập về giá trị ban đầu sau khi gửi, nên phải dựng lại theo giá trị vừa lưu.
    <form key={`${enabled}|${link}|${runTime}`} action={formAction} className="flex flex-col gap-3">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_9rem]">
        <div className="min-w-0">
          <label htmlFor="sync-link" className={labelClassName}>Link Google Sheet</label>
          <input
            id="sync-link"
            name="link"
            type="text"
            defaultValue={link}
            autoComplete="off"
            placeholder="https://docs.google.com/spreadsheets/d/..."
            className={controlClassName}
          />
        </div>
        <div className="min-w-0">
          <label htmlFor="sync-time" className={labelClassName}>Giờ đồng bộ</label>
          <input id="sync-time" name="runTime" type="time" required defaultValue={runTime} className={controlClassName} />
        </div>
      </div>
      <label className="flex min-h-11 items-center gap-2.5 text-sm font-medium text-slate-800">
        <input type="checkbox" name="enabled" value="true" defaultChecked={enabled} className="h-5 w-5 shrink-0 accent-brand" />
        Tự đồng bộ hằng ngày
      </label>
      <p className="text-xs leading-5 text-slate-500">
        File cần mở cho người có link xem. Nếu chủ file tắt chia sẻ này, đồng bộ sẽ dừng.
      </p>
      <PendingSubmitButton className="self-start">Lưu cài đặt</PendingSubmitButton>
      <ActionMessage state={state} />
    </form>
  );
}
