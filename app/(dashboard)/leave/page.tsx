import { redirect } from "next/navigation";
import { FileText } from "lucide-react";
import LeaveRequestList from "@/components/leave/leave-request-list";
import RequestListPage from "@/components/requests/request-list-page";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { requireAuth } from "@/lib/auth/permissions";
import { canApproveWorkflowRequests } from "@/lib/auth/roles";
import { isDashboardLeaveStatus, leaveReportStatusOptions } from "@/lib/dashboard/report-filter-options";
import { getRequestListScopeOptions } from "@/lib/db/queries/users";
import {
  countScopedLeaveRequests,
  countVisibleLeaveRequests,
  getScopedLeaveRequests,
  getVisibleLeaveRequests,
  type LeaveRequestDetail,
} from "@/lib/leave/queries";
import { evaluateLeaveApproval } from "@/lib/leave/workflow";
import { pageOf } from "@/lib/pagination";
import { getRequestListView, type RequestListSearchParams } from "@/lib/requests/list-view";
import type { SafeUser } from "@/lib/types/user";

export const metadata = {
  title: "Đơn nghỉ phép | Tri Thức Việt",
};

export default async function LeaveListPage(props: { searchParams: Promise<RequestListSearchParams> }) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  const status = isDashboardLeaveStatus(searchParams.status) ? searchParams.status : "ALL";
  const view = getRequestListView(user, searchParams, "/leave", status);
  if (!view.canSubmit && !view.hasScope) {
    redirect(canApproveWorkflowRequests(user) ? "/approvals/leave" : "/");
  }

  const isScope = view.activeTab === "scope";
  const [total, scopeOptions] = await Promise.all([
    isScope
      ? countScopedLeaveRequests(user, view.scopeFilter)
      : countVisibleLeaveRequests(user, status),
    isScope
      ? getRequestListScopeOptions(user, view.departmentId, view.teamId)
      : { users: [], departments: [], teams: [] },
  ]);
  const { controls, rowLimit } = pageOf(view.pageRequest, total);
  const requests = isScope
    ? await getScopedLeaveRequests(user, view.scopeFilter, rowLimit)
    : await getVisibleLeaveRequests(user, status, rowLimit);

  // Hiện nút "Duyệt" khi người xem được duyệt đơn này theo đúng quy tắc của
  // trang chi tiết; server vẫn kiểm tra lại khi bấm duyệt.
  const canQuickApprove = (r: LeaveRequestDetail) =>
    isScope &&
    canApproveWorkflowRequests(user) &&
    (r.status === "PENDING" || r.status === "APPROVED_BY_LEAD") &&
    evaluateLeaveApproval(
      user,
      {
        id: r.employee_id,
        role: r.applicant_role,
        roles: r.applicant_roles,
        manager_id: r.applicant_manager_id,
      } as SafeUser,
      r.status,
      r.requires_director_approval,
    ).allowed;

  return (
    <RequestListPage
      user={user}
      view={view}
      title="Quản lý Đơn nghỉ phép"
      description={
        isScope
          ? `Đơn nghỉ phép trong phạm vi: ${getUserDataScopeLabel(user)}`
          : "Theo dõi tiến trình và trạng thái các đơn nghỉ phép cá nhân của bạn."
      }
      createLabel="Tạo đơn nghỉ phép"
      totalBadgeClass="bg-emerald-50 text-brand border-emerald-200"
      statusOptions={leaveReportStatusOptions}
      scopeOptions={scopeOptions}
      pagination={controls}
      empty={{
        icon: FileText,
        title: "Không có đơn nghỉ phép nào",
        mineDescription: "Bạn chưa tạo đơn nghỉ phép nào trong hệ thống.",
      }}
    >
      <LeaveRequestList
        requests={requests}
        viewer={user}
        showEmployee={isScope}
        canQuickApprove={canQuickApprove}
      />
    </RequestListPage>
  );
}
