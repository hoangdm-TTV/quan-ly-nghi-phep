import Link from "next/link";
import { ArrowRight, Clock, CalendarDays } from "lucide-react";
import type { DashboardStats } from "@/lib/dashboard/queries";
import {
  numberTone,
  SectionHeading,
} from "@/components/dashboard/home/shared";

export default function PersonalSummary({ stats }: { stats: DashboardStats }) {
  return (
    <section className="space-y-4">
      <SectionHeading
        title="Đơn cá nhân của tôi"
        detail="Theo dõi nhanh tình trạng nghỉ phép và ra ngoài cá nhân"
        action={
          <div className="flex items-center gap-3 text-sm sm:text-base font-semibold">
            <Link
              href="/leave?tab=mine"
              className="text-[#005a3c] hover:underline"
            >
              Xem đơn nghỉ phép →
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* KPI Card 1: Nghỉ phép */}
        <Link
          href="/dashboard/details?type=leave&scope=mine&status=ALL"
          className="group bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 hover:border-emerald-300 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-emerald-100/80 text-[#005a3c] border border-emerald-200 flex items-center justify-center shrink-0">
                <CalendarDays className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-[#005a3c] transition-colors">
                  Đơn nghỉ phép
                </h3>
                <p className="text-sm text-slate-500">
                  Số đơn đã tạo trong năm
                </p>
              </div>
            </div>
            <span className="flex shrink-0 items-baseline gap-1 leading-none">
              <span
                className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(stats.myLeaveTotal)}`}
              >
                {stats.myLeaveTotal}
              </span>
              <span className="text-sm font-semibold text-slate-500">đơn</span>
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myLeavePending}
                </span>{" "}
                đang chờ
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-emerald-50 text-[#005a3c] border border-emerald-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myLeaveApproved}
                </span>{" "}
                đã duyệt
              </span>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-[#005a3c] group-hover:translate-x-1 transition-all" />
          </div>
        </Link>

        {/* KPI Card 2: Ra ngoài */}
        <Link
          href="/dashboard/details?type=out-office&scope=mine&status=ALL"
          className="group bg-white rounded-2xl p-5 shadow-xs border border-slate-200/90 hover:border-blue-300 hover:shadow-md transition-all flex flex-col justify-between"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl bg-blue-100/80 text-blue-700 border border-blue-200 flex items-center justify-center shrink-0">
                <Clock className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                  Khai báo / đơn trong giờ làm
                </h3>
                <p className="text-sm text-slate-500">
                  Ra ngoài, đi muộn và về sớm
                </p>
              </div>
            </div>
            <span className="flex shrink-0 items-baseline gap-1 leading-none">
              <span
                className={`text-4xl font-black tabular-nums tracking-tight ${numberTone(stats.myOutOfficeTotal)}`}
              >
                {stats.myOutOfficeTotal}
              </span>
              <span className="text-sm font-semibold text-slate-500">đơn</span>
            </span>
          </div>

          <div className="mt-4 pt-4 border-t border-slate-100 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-amber-50 text-amber-700 border border-amber-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myOutOfficePending}
                </span>{" "}
                đang chờ
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-emerald-50 text-[#005a3c] border border-emerald-200">
                <span className="mr-1 text-base font-black tabular-nums">
                  {stats.myOutOfficeCompleted}
                </span>{" "}
                hoàn tất
              </span>
              <span className="inline-flex items-center px-2 py-0.5 rounded-md text-sm font-bold bg-violet-50 text-violet-700 border border-violet-200">
                <span className="mr-1 text-base font-black tabular-nums">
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
