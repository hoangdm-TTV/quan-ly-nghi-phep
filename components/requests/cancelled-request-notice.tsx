import { Ban } from "lucide-react";
import { formatDateTimeVN } from "@/lib/date-time";
import type { RequestCancellationInfo } from "@/lib/requests/cancel-completed";

/** Khung báo đơn đã bị huỷ: ai huỷ, lúc nào, lý do. */
export default function CancelledRequestNotice({
  cancellation,
}: {
  cancellation: RequestCancellationInfo | null;
}) {
  return (
    <div className="p-4 bg-slate-100 border border-slate-300 rounded-lg space-y-1">
      <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
        <Ban className="w-4 h-4 text-slate-600" />
        Đơn này đã bị huỷ
      </div>
      {cancellation ? (
        <>
          <p className="text-xs text-slate-700">
            <span className="font-medium">Người huỷ:</span>{" "}
            {cancellation.actor_name || "Không rõ"} ·{" "}
            {formatDateTimeVN(cancellation.created_at)}
          </p>
          <p className="text-xs text-slate-700 whitespace-pre-wrap">
            <span className="font-medium">Lý do huỷ:</span>{" "}
            {cancellation.cancel_reason || "Không có lý do chi tiết"}
          </p>
        </>
      ) : (
        <p className="text-xs text-slate-700">
          Đơn không còn hiệu lực và không được tính vào ngày phép hay thống kê.
        </p>
      )}
    </div>
  );
}
