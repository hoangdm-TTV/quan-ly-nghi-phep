import { redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/permissions";
import {
  getLeaveNoticeExceptionManagerData,
} from "@/lib/leave/notice-exceptions";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import NoticeExceptionManager from "@/components/leave/notice-exception-manager";

export const metadata = {
  title: "Ngoại lệ báo trước | Tri Thức Việt",
};

export default async function LeaveNoticeExceptionsPage() {
  const user = await requireAuth();
  if (user.role !== "DIRECTOR") redirect("/");

  const { employees, grants } = await getLeaveNoticeExceptionManagerData();
  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">
          Dành cho Giám đốc
        </p>
        <h1 className="mt-1 text-2xl font-black text-slate-900">
          Ngoại lệ thời hạn báo trước
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Quy tắc thường: nhân viên phải gửi đơn nghỉ phép trước ít nhất 3 ngày
          dương lịch. Cấp ngoại lệ khi có việc đột xuất.
        </p>
      </header>
      <NoticeExceptionManager
        employees={employees}
        grants={grants}
        today={getVietnamDateOnly()}
      />
    </div>
  );
}
