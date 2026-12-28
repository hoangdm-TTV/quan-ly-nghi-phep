import Link from "next/link";
import { ArrowRight, Camera, DoorOpen } from "lucide-react";
import type { OngoingOuting } from "@/lib/out-office/queries";
import { formatIsoDateVN } from "@/lib/date-time";

/** Việc người dùng phải tự làm tiếp với đơn ra ngoài / về sớm đã duyệt. */
export default function OngoingOutings({ outings }: { outings: OngoingOuting[] }) {
  if (outings.length === 0) return null;
  return (
    <section aria-label="Việc cần làm tiếp" className="space-y-2">
      {outings.map((outing) => {
        const Icon = outing.has_departed ? Camera : DoorOpen;
        return (
          <Link
            key={outing.id}
            href={`/out-office/${outing.id}${outing.has_departed ? "#return-photo" : ""}`}
            className="flex items-center gap-3 rounded-2xl border border-blue-200 bg-blue-50 p-4 text-blue-950 transition-colors hover:border-blue-300"
          >
            <Icon className="h-6 w-6 shrink-0 text-blue-700" aria-hidden />
            <span className="min-w-0 flex-1">
              <span className="block font-bold">
                {outing.has_departed
                  ? "Bạn đã quay lại? Tải ảnh Timemark để hoàn tất"
                  : "Đơn đã duyệt: đưa Bảo vệ xem trước khi ra"}
              </span>
              <span className="block text-sm text-blue-900">
                {outing.request_kind === "EARLY_DEPARTURE" ? "Về sớm" : "Ra ngoài"} ·{" "}
                {formatIsoDateVN(outing.request_date)} · {outing.start_time}–{outing.end_time}
              </span>
            </span>
            <ArrowRight className="h-4 w-4 shrink-0 text-blue-700" aria-hidden />
          </Link>
        );
      })}
    </section>
  );
}
