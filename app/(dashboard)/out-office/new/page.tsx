import { requireAuth } from "@/lib/auth/permissions";
import {
  canSubmitPersonalRequests,
  canApproveWorkflowRequests,
} from "@/lib/auth/roles";
import { redirect } from "next/navigation";
import OutOfficeForm from "@/components/out-office/out-office-form";

export const metadata = {
  title: "Tạo đơn Ra ngoài / Đi muộn / Về sớm | Tri Thức Việt",
};

export default async function NewOutOfficePage() {
  const user = await requireAuth();

  if (!canSubmitPersonalRequests(user)) {
    redirect(
      canApproveWorkflowRequests(user) ? "/approvals/out-office" : "/",
    );
  }

  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <div className="bg-white rounded-2xl p-4 shadow-xs sm:p-6 border border-slate-200/90">
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Ra ngoài / Đi muộn / Về sớm
        </h1>
        <p className="mt-1 hidden text-sm text-slate-500 sm:block">
          Chọn đi muộn (chỉ ghi nhận), về sớm hoặc ra ngoài. Về sớm và ra ngoài
          cần quản lý được gán duyệt; giờ làm chuẩn là 07:30–18:00.
        </p>
      </div>

      <div className="bg-white rounded-2xl p-4 shadow-xs sm:p-6 border border-slate-200/90">
        <OutOfficeForm userId={user.id} />
      </div>
    </div>
  );
}
