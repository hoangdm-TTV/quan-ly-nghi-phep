import { requireAuth } from "@/lib/auth/permissions";
import {
  canSubmitPersonalRequests,
  canApproveWorkflowRequests,
} from "@/lib/auth/roles";
import { redirect } from "next/navigation";
import OutOfficeForm from "@/components/out-office/out-office-form";

export const metadata = {
  title: "Tạo khai báo / đơn trong giờ làm | Tri Thức Việt",
};

export default async function NewOutOfficePage() {
  const user = await requireAuth();

  if (!canSubmitPersonalRequests(user.role)) {
    redirect(
      canApproveWorkflowRequests(user.role) ? "/approvals/out-office" : "/",
    );
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200/90">
        <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
          Tạo khai báo / đơn trong giờ làm
        </h1>
        <p className="text-xs sm:text-sm text-slate-500 mt-1">
          Chọn đi muộn (chỉ ghi nhận), về sớm hoặc ra ngoài. Về sớm và ra ngoài
          cần quản lý được gán duyệt; giờ làm chuẩn là 07:30–18:00.
        </p>
      </div>

      <div className="bg-white rounded-2xl p-6 shadow-xs border border-slate-200/90">
        <OutOfficeForm />
      </div>
    </div>
  );
}
