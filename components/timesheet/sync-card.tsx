import StatusBadge from "@/components/shared/status-badge";
import { formatDateTimeVN } from "@/lib/date-time";
import type { SyncStatus, TimesheetSync } from "@/lib/timesheet/sync";
import { SyncNowButton, SyncSettingsForm } from "./sync-controls";

const STATUS: Record<SyncStatus, { label: string; tone: "success" | "info" | "warning" | "danger" }> = {
  OK: { label: "Thành công", tone: "success" },
  RUNNING: { label: "Đang chạy", tone: "info" },
  RETRY: { label: "Lỗi tạm thời", tone: "warning" },
  ERROR: { label: "Lỗi", tone: "danger" },
};

export default function SyncCard({
  sync,
  canConfigure,
}: {
  sync: TimesheetSync | null;
  canConfigure: boolean;
}) {
  const status = sync?.last_status ? STATUS[sync.last_status] : null;
  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <div>
        <h2 className="text-base font-bold text-slate-900">Đồng bộ từ Google Sheet</h2>
        <p className="mt-1 text-sm text-slate-600">
          {sync?.enabled
            ? `Tự chạy lúc ${sync.run_time} hằng ngày. Nhân viên thấy ngay dạng Tạm tính.`
            : "Tự đồng bộ hằng ngày đang tắt."}
        </p>
        {status && sync?.last_run_at && (
          <div className="mt-3 space-y-1.5 text-sm text-slate-700">
            <p className="flex flex-wrap items-center gap-2">
              Lần gần nhất: {formatDateTimeVN(sync.last_run_at)} <StatusBadge {...status} />
            </p>
            {sync.last_message && <p className="break-words text-xs leading-5 text-slate-500">{sync.last_message}</p>}
          </div>
        )}
      </div>
      {sync?.file_id && <SyncNowButton />}
      {canConfigure && (
        <details open={!sync?.file_id} className="rounded-xl border border-slate-200">
          <summary className="flex min-h-11 cursor-pointer items-center px-4 text-sm font-semibold text-slate-800">
            Cài đặt đồng bộ
          </summary>
          <div className="border-t border-slate-200 p-4">
            <SyncSettingsForm
              enabled={sync?.enabled ?? false}
              link={sync?.file_id ? `https://docs.google.com/spreadsheets/d/${sync.file_id}` : ""}
              runTime={sync?.run_time ?? "12:00"}
            />
          </div>
        </details>
      )}
    </section>
  );
}
