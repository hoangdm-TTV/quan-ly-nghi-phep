import { ChevronDown } from "lucide-react";
import type { BehaviorSettings } from "@/lib/behavior/settings";
import { SIGNAL_LABELS } from "@/lib/behavior/signals";
import { describeWorkHours } from "@/lib/behavior/staff-list";

/** Cách xếp mức theo cài đặt đang dùng, để Admin giải thích được khi nhân viên hỏi. */
export default function RulesNote({ settings }: { settings: BehaviorSettings }) {
  const { watchThreshold, attentionThreshold, disabledSignals } = settings;
  return (
    <details className="group rounded-2xl border border-slate-200 bg-white px-4 text-sm text-slate-600 shadow-xs sm:px-5">
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between font-semibold text-slate-800">
        Cách xếp mức
        <ChevronDown className="h-4 w-4 shrink-0 text-slate-500 group-open:rotate-180" aria-hidden />
      </summary>
      <ul className="list-disc space-y-1.5 pb-4 pl-5">
        <li>
          Đếm số dấu hiệu trong kỳ đang xem: từ {watchThreshold} dấu hiệu là <strong>Theo dõi</strong>, từ{" "}
          {attentionThreshold} là <strong>Cần chú ý</strong>. Kỳ dài hơn 31 ngày thì lấy tháng có nhiều dấu hiệu nhất.
          Xem theo ngày hoặc tuần nên số dấu hiệu ít hơn, muốn đánh giá thì xem theo tháng.
        </li>
        <li>
          Mỗi lần sau đây là một dấu hiệu: đi muộn, về sớm, ra ngoài việc riêng về trễ, xin nghỉ gấp cần ngoại lệ, tự hủy
          đơn đã duyệt, một đơn sửa từ 2 lần, bị từ chối, ảnh xác nhận về thiếu giờ chụp hoặc lệch quá 30 phút.
        </li>
        <li>
          <strong>Không làm đơn:</strong> so giờ chấm công với giờ làm {describeWorkHours(settings)}. Chỉ xét ngày làm việc
          có đủ giờ vào và giờ ra; bỏ qua Chủ nhật, ngày lễ, ca đêm, ngày có đơn nghỉ, đơn đi muộn/về sớm hoặc đơn ra ngoài
          trùng lúc đó, các bộ phận và những người được miễn đối chiếu.
        </li>
        <li>Không tính: đi muộn, về sớm vào Chủ nhật hoặc ngày lễ (dù có đơn hay không), ra ngoài vì công việc về trễ, về sau 18:00, nghỉ sát Chủ nhật/ngày lễ, số lần dùng app.</li>
        {disabledSignals.length > 0 && (
          <li>
            Admin đang tắt: {disabledSignals.map((kind) => SIGNAL_LABELS[kind].toLocaleLowerCase("vi")).join(", ")}.
          </li>
        )}
        <li>Đơn hủy khi còn chờ duyệt bị xóa hẳn nên không đếm được.</li>
        <li>Đây là số liệu để trao đổi với nhân viên, hãy xem lý do trong từng đơn trước khi kết luận.</li>
      </ul>
    </details>
  );
}
