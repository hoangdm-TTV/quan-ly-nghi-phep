import Link from "next/link";
import { AlertCircle } from "lucide-react";

export default function ApprovalNotice({
  leaveCount,
  outOfficeCount,
}: {
  leaveCount: number;
  outOfficeCount: number;
}) {
  const total = leaveCount + outOfficeCount;
  if (total === 0) return null;

  return (
    <section
      role="status"
      className="flex flex-col gap-3 rounded-xl border border-amber-300 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div>
          <p className="font-bold text-amber-950">
            Có {total} đơn cần bạn xử lý
          </p>
          <p className="text-sm text-amber-800">
            {leaveCount > 0 && `${leaveCount} nghỉ phép`}
            {leaveCount > 0 && outOfficeCount > 0 && " · "}
            {outOfficeCount > 0 && `${outOfficeCount} ra ngoài`}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {leaveCount > 0 && (
          <Link
            href="/approvals/leave"
            className="rounded-lg bg-[#005a3c] px-3 py-2 text-sm font-bold text-white hover:bg-[#044e3f]"
          >
            Duyệt nghỉ phép
          </Link>
        )}
        {outOfficeCount > 0 && (
          <Link
            href="/approvals/out-office"
            className="rounded-lg bg-slate-800 px-3 py-2 text-sm font-bold text-white hover:bg-slate-900"
          >
            Duyệt ra ngoài
          </Link>
        )}
      </div>
    </section>
  );
}
