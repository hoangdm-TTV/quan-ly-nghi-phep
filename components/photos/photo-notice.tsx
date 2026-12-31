import { EVIDENCE_PHOTO_MONTHS, ROUTINE_PHOTO_MONTHS } from "@/lib/photos/rules";

const ITEMS = [
  { title: "Lưu gì", text: "Ảnh bạn chụp hoặc tải lên, giờ chụp và vị trí lúc chụp." },
  {
    title: "Để làm gì",
    text: "Chấm công theo giờ, xác nhận bạn đã về sau khi ra ngoài, và đối chiếu khi có thắc mắc về công, lương.",
  },
  {
    title: "Ai xem được",
    text: "Bạn và Admin. Ảnh xác nhận đã về thì thêm trưởng nhóm, quản lý của bạn, Giám đốc và Kế toán.",
  },
  {
    title: "Giữ bao lâu",
    text: `${ROUTINE_PHOTO_MONTHS} tháng. Riêng ảnh của ngày chấm thiếu, chấm muộn hoặc được sửa giờ, và ảnh xác nhận đã về: ${EVIDENCE_PHOTO_MONTHS} tháng. Đang có khiếu nại thì giữ tới khi giải quyết xong. Hết hạn thì ảnh tự xóa, bản sao lưu xóa sau đó khoảng 1 tháng.`,
  },
  {
    title: "Gửi gì ra ngoài công ty",
    text: "Ảnh tải lên không có sẵn giờ chụp được gửi cho Google để đọc giờ in trên ảnh. Tọa độ, không kèm tên bạn, được gửi cho OpenStreetMap để lấy tên đường. Bản sao lưu nếu lưu ở ngoài thì được mã hóa.",
  },
  {
    title: "Nếu không đồng ý hoặc sau này đổi ý",
    text: "Báo Admin để thống nhất cách chấm công khác; ra ngoài về thì nhờ Kế toán xác nhận. Ảnh đã gửi trước đó vẫn được giữ tới hết hạn để đối chiếu.",
  },
];

/** Nội dung xin đồng ý trước khi dùng ảnh và vị trí. Đổi ý nào ở đây thì tăng PHOTO_NOTICE_VERSION để hỏi lại mọi người. */
export default function PhotoNotice() {
  return (
    <dl className="space-y-3 text-sm text-slate-700">
      {ITEMS.map(({ title, text }) => (
        <div key={title}>
          <dt className="font-semibold text-slate-900">{title}</dt>
          <dd>{text}</dd>
        </div>
      ))}
    </dl>
  );
}
