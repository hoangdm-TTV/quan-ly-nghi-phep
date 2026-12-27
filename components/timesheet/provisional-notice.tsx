import StatusBadge from "@/components/shared/status-badge";
import { formatDateTimeVN } from "@/lib/date-time";
import type { TimesheetStatus } from "@/lib/timesheet/types";

/** Báo số liệu đồng bộ hằng ngày còn thay đổi; bản đã chốt thì không hiện gì. */
export default function ProvisionalNotice({ status, updatedAt }: { status: TimesheetStatus; updatedAt: Date }) {
  if (status !== "PROVISIONAL") return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <StatusBadge label="Tạm tính" tone="warning" />
      <p className="min-w-0">
        Cập nhật lúc {formatDateTimeVN(updatedAt)}. Số liệu còn thay đổi cho tới khi Kế toán chốt công.
      </p>
    </div>
  );
}
