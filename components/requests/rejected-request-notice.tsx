import { ShieldAlert } from "lucide-react";

/** Thông báo đơn bị từ chối ở trang chi tiết, kèm người xử lý và lý do. */
export default function RejectedRequestNotice({
  title,
  rejectedByLabel,
  rejectedBy,
  reason,
}: {
  title: string;
  rejectedByLabel: string;
  rejectedBy: string;
  reason: string | null;
}) {
  return (
    <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg space-y-1">
      <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm">
        <ShieldAlert className="w-4 h-4 text-rose-600" />
        {title}
      </div>
      <p className="text-xs text-rose-700">
        <span className="font-medium">{rejectedByLabel}:</span>{" "}
        {rejectedBy}
      </p>
      <p className="text-xs text-rose-700">
        <span className="font-medium">Lý do từ chối:</span>{" "}
        {reason || "Không có lý do chi tiết"}
      </p>
    </div>
  );
}
