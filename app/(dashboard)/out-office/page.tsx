import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import OutOfficeRequestList from "@/components/out-office/out-office-request-list";
import RequestListPage from "@/components/requests/request-list-page";
import { getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { requireAuth } from "@/lib/auth/permissions";
import { canApproveOutOfficeRequests, canApproveWorkflowRequests } from "@/lib/auth/roles";
import { isDashboardOutOfficeStatus, outOfficeReportStatusOptions } from "@/lib/dashboard/report-filter-options";
import { getRequestListScopeOptions } from "@/lib/db/queries/users";
import {
  countScopedOutOfficeRequests,
  countVisibleOutOfficeRequests,
  getScopedOutOfficeRequests,
  getVisibleOutOfficeRequests,
  type OutOfficeDetail,
} from "@/lib/out-office/queries";
import { evaluateOutOfficeApproval } from "@/lib/out-office/workflow";
import { pageOf } from "@/lib/pagination";
import { getRequestListView, type RequestListSearchParams } from "@/lib/requests/list-view";
import type { SafeUser } from "@/lib/types/user";

export const metadata = {
  title: "Đơn ra ngoài | Tri Thức Việt",
};

export default async function OutOfficeListPage(props: { searchParams: Promise<RequestListSearchParams> }) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  const status = isDashboardOutOfficeStatus(searchParams.status) ? searchParams.status : "ALL";
  const view = getRequestListView(user, searchParams, "/out-office", status);
  if (!view.canSubmit && !view.hasScope) {
    redirect(canApproveWorkflowRequests(user) ? "/approvals/out-office" : "/");
  }

  const isScope = view.activeTab === "scope";
  const [total, scopeOptions] = await Promise.all([
    isScope
      ? countScopedOutOfficeRequests(user, view.scopeFilter)
      : countVisibleOutOfficeRequests(user, status),
    isScope
      ? getRequestListScopeOptions(user, view.departmentId, view.teamId)
      : { users: [], departments: [], teams: [] },
  ]);
  const { controls, rowLimit } = pageOf(view.pageRequest, total);
  const requests = isScope
    ? await getScopedOutOfficeRequests(user, view.scopeFilter, rowLimit)
    : await getVisibleOutOfficeRequests(user, status, rowLimit);

  // Hiện nút "Duyệt" khi người xem được duyệt đơn này theo đúng quy tắc của
  // trang chi tiết; server vẫn kiểm tra lại khi bấm duyệt.
  const canQuickApprove = (r: OutOfficeDetail) =>
    isScope &&
    canApproveOutOfficeRequests(user) &&
    r.status === "PENDING" &&
    Boolean(r.applicant_roles) &&
    evaluateOutOfficeApproval(
      user,
      {
        id: r.employee_id,
        roles: r.applicant_roles,
        manager_id: r.applicant_manager_id ?? null,
        team_id: r.applicant_team_id ?? null,
      } as SafeUser,
      r.status,
    ).allowed;

  return (
    <RequestListPage
      user={user}
      view={view}
      title="Quản lý Đơn xin ra ngoài"
      description={
        isScope
          ? `Đơn ra ngoài trong phạm vi: ${getUserDataScopeLabel(user)}`
          : "Theo dõi tiến trình và trạng thái các đơn ra ngoài do bạn tạo."
      }
      createLabel="Tạo đơn ra ngoài"
      totalBadgeClass="bg-blue-50 text-blue-700 border-blue-200"
      statusOptions={outOfficeReportStatusOptions}
      scopeOptions={scopeOptions}
      pagination={controls}
      empty={{
        icon: Clock,
        title: "Không có đơn xin ra ngoài nào",
        mineDescription: "Bạn chưa tạo đơn ra ngoài nào trong hệ thống.",
      }}
    >
      <OutOfficeRequestList
        requests={requests}
        viewer={user}
        showEmployee={isScope}
        canQuickApprove={canQuickApprove}
      />
    </RequestListPage>
  );
}
