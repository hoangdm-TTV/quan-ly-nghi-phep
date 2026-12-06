import Link from "next/link";
import { ArrowRight, AlertCircle } from "lucide-react";

export default function ApprovalQueue({
  leaveRequests,
  outOfficeRequests,
}: {
  leaveRequests: Array<{
    id: string;
    employee_name: string;
    start_date: string;
    end_date: string;
    duration_days: number;
  }>;
  outOfficeRequests: Array<{
    id: string;
    employee_name: string;
    request_date: string;
    start_time: string;
    end_time: string;
  }>;
}) {
  const leavePreview = leaveRequests.slice(0, 3);
  const outOfficePreview = outOfficeRequests.slice(0, 3);
  const total = leavePreview.length + outOfficePreview.length;
  if (total === 0) return null;

  return (
    <section className="bg-gradient-to-r from-amber-500/10 via-amber-500/5 to-white rounded-2xl p-5 sm:p-6 shadow-xs border border-amber-200/90 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-xs">
            <AlertCircle className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Hàng đợi phê duyệt cần xử lý
            </h2>
            <p className="text-sm text-slate-600">
              Đang hiển thị tối đa 3 đơn mỗi loại; mở hàng đợi để xem toàn bộ.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {leavePreview.length > 0 && (
            <Link
              href="/approvals/leave"
              className="px-3 py-1.5 text-sm font-bold rounded-lg bg-[#005a3c] text-white hover:bg-[#044e3f] shadow-xs transition-colors"
            >
              Duyệt nghỉ phép
            </Link>
          )}
          {outOfficePreview.length > 0 && (
            <Link
              href="/approvals/out-office"
              className="px-3 py-1.5 text-sm font-bold rounded-lg bg-slate-800 text-white hover:bg-slate-900 shadow-xs transition-colors"
            >
              Duyệt ra ngoài
            </Link>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
        {leavePreview.map((r) => (
          <Link
            key={r.id}
            href={`/leave/${r.id}`}
            className="p-3 bg-white rounded-xl border border-amber-200/70 hover:border-amber-400 hover:shadow-xs transition-all flex items-center justify-between"
          >
            <div>
              <p className="text-sm font-bold text-slate-900">
                {r.employee_name}
              </p>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Nghỉ phép: {r.start_date} → {r.end_date} ({r.duration_days}{" "}
                ngày)
              </p>
            </div>
            <span className="text-sm font-semibold text-[#005a3c] flex items-center gap-1">
              Xem đơn <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        ))}
        {outOfficePreview.map((r) => (
          <Link
            key={r.id}
            href={`/out-office/${r.id}`}
            className="p-3 bg-white rounded-xl border border-amber-200/70 hover:border-amber-400 hover:shadow-xs transition-all flex items-center justify-between"
          >
            <div>
              <p className="text-sm font-bold text-slate-900">
                {r.employee_name}
              </p>
              <p className="text-[13px] text-slate-500 mt-0.5">
                Ra ngoài: {r.request_date} ({r.start_time} - {r.end_time})
              </p>
            </div>
            <span className="text-sm font-semibold text-blue-700 flex items-center gap-1">
              Xem đơn <ArrowRight className="w-3.5 h-3.5" />
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
