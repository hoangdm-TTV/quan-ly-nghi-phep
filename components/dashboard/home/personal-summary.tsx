import Link from "next/link";
import { ArrowRight, Clock, CalendarDays } from "lucide-react";
import type { DashboardStats } from "@/lib/dashboard/queries";
import {
  numberTone,
  SectionHeading,
} from "@/components/dashboard/home/shared";

export default function PersonalSummary({
  stats,
  yearStart,
}: {
  stats: DashboardStats;
  /** Ngày 01/01 (YYYY-MM-DD) mà `stats` bắt đầu đếm; danh sách mở ra lọc từ cùng ngày này. */
  yearStart: string;
}) {
  const period = `từ đầu năm ${yearStart.slice(0, 4)}`;

  return (
    <section className="space-y-4">
      <SectionHeading
        title="Đơn cá nhân của tôi"
        detail="Theo dõi nhanh tình trạng nghỉ phép và ra ngoài cá nhân"
        action={
          <div className="flex items-center gap-3 text-sm sm:text-base font-semibold">
            <Link
              href="/leave?tab=mine"
              className="inline-flex min-h-11 items-center text-brand hover:underline mouse:min-h-0"
            >
              Xem đơn nghỉ phép →
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* KPI Card 1: Nghỉ phép */}
        <Link
          href={`/dashboard/details?type=leave&scope=mine&status=ALL&from=${yearStart}`}
          className="group bg-white rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] border border-slate-200/70 border-t-4 border-t-brand hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-emerald-500/10 text-brand flex items-center justify-center shrink-0">
                <CalendarDays className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-brand transition-colors">
                  Đơn nghỉ phép
                </h3>
                <p className="text-sm text-slate-500">
                  Số đơn {period}
                </p>
              </div>
            </div>
            <span className="flex shrink-0 items-baseline gap-1 leading-none">
              <span
                className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(stats.myLeaveTotal, "text-brand")}`}
              >
                {stats.myLeaveTotal}
              </span>
              <span className="text-sm font-semibold text-slate-500">đơn</span>
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-500/10 text-amber-800">
                <span className="mr-1 text-sm font-bold tabular-nums">
                  {stats.myLeavePending}
                </span>{" "}
                đang chờ
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-brand">
                <span className="mr-1 text-sm font-bold tabular-nums">
                  {stats.myLeaveApproved}
                </span>{" "}
                đã duyệt
              </span>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-brand group-hover:translate-x-1 transition-all" />
          </div>
        </Link>

        {/* KPI Card 2: Ra ngoài */}
        <Link
          href={`/dashboard/details?type=out-office&scope=mine&status=ALL&from=${yearStart}`}
          className="group bg-white rounded-2xl p-5 shadow-[0_1px_3px_rgba(15,23,42,0.04)] border border-slate-200/70 border-t-4 border-t-blue-600 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-xl bg-blue-500/10 text-blue-700 flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                  Khai báo / đơn trong giờ làm
                </h3>
                <p className="text-sm text-slate-500">
                  Ra ngoài, đi muộn, về sớm {period}
                </p>
              </div>
            </div>
            <span className="flex shrink-0 items-baseline gap-1 leading-none">
              <span
                className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(stats.myOutOfficeTotal, "text-blue-700")}`}
              >
                {stats.myOutOfficeTotal}
              </span>
              <span className="text-sm font-semibold text-slate-500">đơn</span>
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2 flex-wrap">
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-amber-500/10 text-amber-800">
                <span className="mr-1 text-sm font-bold tabular-nums">
                  {stats.myOutOfficePending}
                </span>{" "}
                đang chờ
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-emerald-500/10 text-brand">
                <span className="mr-1 text-sm font-bold tabular-nums">
                  {stats.myOutOfficeCompleted}
                </span>{" "}
                hoàn tất
              </span>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-lg text-xs font-semibold bg-violet-500/10 text-violet-700">
                <span className="mr-1 text-sm font-bold tabular-nums">
                  {stats.myOutOfficeRecorded}
                </span>{" "}
                đã ghi nhận
              </span>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-blue-700 group-hover:translate-x-1 transition-all" />
          </div>
        </Link>
      </div>
    </section>
  );
}
