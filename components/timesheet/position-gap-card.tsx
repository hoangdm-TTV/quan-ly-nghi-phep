import { groupPositionGaps, type PositionGap } from "@/lib/timesheet/position-gaps";
import PositionGapGroups from "./position-gap-groups";

/** Danh sách người có Chức vụ trong app khác Bộ phận ở bảng công, để Admin tự chọn sửa bên nào. */
export default function PositionGapCard({ gaps }: { gaps: PositionGap[] }) {
  return (
    <section id="chuc-vu" className="scroll-mt-20 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:p-6">
      <h2 className="text-base font-bold text-slate-900">Chức vụ khác Bộ phận</h2>
      {gaps.length === 0 ? (
        <p className="mt-2 text-sm text-slate-700">Chức vụ trong ứng dụng đã khớp với Bộ phận ở bảng công.</p>
      ) : (
        <p className="mt-1 text-sm leading-6 text-slate-600">
          <strong className="text-slate-900">{gaps.length}</strong> người có Chức vụ khác Bộ phận ở bảng công gần nhất.
          Bảng công đúng thì mở nhóm, bỏ chọn người không đổi rồi bấm nút đổi. Ứng dụng đúng thì sửa Bộ phận trên
          Google Sheet rồi đồng bộ lại. Bấm vào tên để sửa riêng một người.
        </p>
      )}
      <PositionGapGroups groups={groupPositionGaps(gaps)} />
    </section>
  );
}
