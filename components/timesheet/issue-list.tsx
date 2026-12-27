import type { IssueKind, TimesheetIssue } from "@/lib/timesheet/types";

/** Thứ tự hiện: việc có thể làm sai người/sai tiền trước. */
const GROUPS: Array<{ kind: IssueKind; title: string; hint: string }> = [
  { kind: "NAME_MISMATCH", title: "Mã đúng nhưng tên khác", hint: "Người này chưa xem được công. Sửa mã trong file hoặc hồ sơ nhân sự rồi tải lại." },
  { kind: "DUPLICATE_CODE", title: "Trùng mã nhân viên", hint: "Các dòng trùng chưa gắn cho ai. Sửa mã trong file rồi tải lại." },
  { kind: "NO_CODE", title: "Thiếu mã nhân viên", hint: "Điền mã trong file rồi tải lại để người này xem được công." },
  { kind: "NO_ACCOUNT", title: "Chưa có tài khoản", hint: "Tạo tài khoản với đúng mã nhân viên rồi tải lại file." },
  { kind: "TOTAL_MISMATCH", title: "Tổng không khớp với từng ngày", hint: "Ứng dụng giữ nguyên tổng trong file. Hãy kiểm tra lại." },
  { kind: "LEAVE_MISMATCH", title: "Lệch với đơn nghỉ phép", hint: "So với các đơn nghỉ đã duyệt trên ứng dụng." },
  { kind: "CLOCK_TIME", title: "Còn giờ chấm chưa quy ra công", hint: "Các ô này không được cộng vào tổng khi đối chiếu." },
  { kind: "UNKNOWN_SYMBOL", title: "Ký hiệu lạ", hint: "Nhân viên sẽ thấy đúng chữ đang ghi trong file." },
];

export default function IssueList({ issues }: { issues: TimesheetIssue[] }) {
  if (!issues.length) {
    return <p className="text-sm text-emerald-800">Không có điểm nào cần kiểm tra.</p>;
  }
  return (
    <div className="space-y-2">
      {GROUPS.map(({ kind, title, hint }) => {
        const items = issues.filter((issue) => issue.kind === kind);
        if (!items.length) return null;
        return (
          <details key={kind} className="rounded-xl border border-amber-200 bg-amber-50/60">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between gap-3 px-4 py-2 text-sm font-semibold text-amber-950">
              <span className="min-w-0">{title}</span>
              <span className="shrink-0 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-bold">{items.length}</span>
            </summary>
            <div className="border-t border-amber-200 bg-white px-4 py-3">
              <p className="text-xs text-slate-500">{hint}</p>
              <ul className="mt-2 max-h-80 divide-y divide-slate-100 overflow-y-auto">
                {items.map((issue, index) => (
                  <li key={index} className="py-2 text-sm text-slate-700">
                    <span className="font-semibold text-slate-900">{issue.employeeName}</span>
                    {issue.employeeCode && <span className="text-slate-500"> · {issue.employeeCode}</span>}
                    <span className="block text-xs leading-5 text-slate-600">{issue.message}</span>
                  </li>
                ))}
              </ul>
            </div>
          </details>
        );
      })}
    </div>
  );
}
