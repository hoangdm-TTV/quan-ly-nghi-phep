import StatusBadge from "@/components/shared/status-badge";
import { formatDateTimeVN } from "@/lib/date-time";
import type { TimesheetStatus } from "@/lib/timesheet/types";

/** Báo số liệu đồng bộ hằng ngày còn thay đổi; bản đã chốt thì không hiện gì. */
export default function ProvisionalNotice({
  status,
  hasTotals,
  updatedAt,
}: {
  status: TimesheetStatus;
  /** FALSE: mới có giờ chấm công vào/ra. */
  hasTotals: boolean;
  updatedAt: Date;
}) {
  if (status !== "PROVISIONAL") return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <StatusBadge label={hasTotals ? "Tạm tính" : "Chưa tổng hợp công"} tone="warning" />
      <p className="min-w-0">
        Cập nhật lúc {formatDateTimeVN(updatedAt)}. {hasTotals ? "Số công còn thay đổi cho tới khi chốt công." : "Đây là giờ chấm công, chưa phải số công."}
      </p>
    </div>
  );
}

/** Báo số công do ứng dụng tính từ giờ chấm, Kế toán chưa tổng hợp tháng này. */
export function ComputedNotice({ updatedAt, lastDay }: { updatedAt: Date; lastDay: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-950">
      <StatusBadge label="Tính từ giờ chấm" tone="warning" />
      <p className="min-w-0">
        Tính tới hết ngày {lastDay}, giờ chấm cập nhật lúc {formatDateTimeVN(updatedAt)}. Kế toán tổng hợp xong thì số của Kế toán sẽ thay vào đây.
      </p>
    </div>
  );
}
