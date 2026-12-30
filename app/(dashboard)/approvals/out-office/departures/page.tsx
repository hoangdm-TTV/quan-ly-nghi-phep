import { isUuid } from "@/lib/validation/uuid";
import QueueEmployeeFilter from "@/components/requests/queue-employee-filter";
import { uniqueEmployees } from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import { requireAuth } from "@/lib/auth/permissions";
import { canConfirmOutOfficeDepartures } from "@/lib/auth/roles";
import { getPendingOutOfficeDepartureConfirmations, getPendingOutOfficeDepartureConfirmationCount } from "@/lib/out-office/queries";
import EmptyState from "@/components/shared/empty-state";
import ConfirmationCard from "@/components/requests/confirmation-card";
import QueueTabs from "@/components/requests/queue-tabs";
import DepartureConfirmationActions from "@/components/out-office/departure-confirmation-actions";
import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import PaginationControls from "@/components/shared/pagination-controls";
import { paginate, parsePageRequest, type PageParams } from "@/lib/pagination";
import { ConfirmationQueueHeader } from "@/components/requests/queue-page-header";

export const metadata = { title: "Xác nhận nhân viên bắt đầu ra | Tri Thức Việt" };

export default async function OutOfficeDepartureConfirmationsPage(props: { searchParams?: Promise<PageParams & { employeeId?: string }> }) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canConfirmOutOfficeDepartures(user)) redirect("/");
  const employeeId = isUuid(searchParams?.employeeId) ? searchParams.employeeId : undefined;
  const canOpenEmployee = canViewRequestScope(user);
  const [total, queueAll] = await Promise.all([
    getPendingOutOfficeDepartureConfirmationCount(user),
    getPendingOutOfficeDepartureConfirmations(user),
  ]);
  // Bộ lọc nhân viên cần cả hàng đợi nên lọc và cắt trang ngay từ đó, khỏi truy vấn lần nữa.
  const { items: requests, controls } = paginate(
    employeeId ? queueAll.filter((request) => request.employee_id === employeeId) : queueAll,
    parsePageRequest(searchParams ?? {}),
  );
  return <div className="space-y-3 sm:space-y-6">
    <QueueTabs user={user} current="departures" />
    <ConfirmationQueueHeader
      title="Đơn ra ngoài chờ Bảo vệ xác nhận"
      description="Xác nhận vào thời điểm nhân viên thực tế bắt đầu ra ngoài; hệ thống tự ghi nhận giờ và người xác nhận."
      badge={<>{total} đơn chờ xác nhận</>}
    />
    {queueAll.length > 0 && (
      <QueueEmployeeFilter action="/approvals/out-office/departures" employeeId={employeeId} pageSize={searchParams?.pageSize} users={uniqueEmployees(queueAll)} />
    )}
    {!requests.length ? <EmptyState icon={Clock} tone="brand" title="Không có đơn chờ xác nhận" /> :
      <section className="space-y-3 sm:space-y-4">
        {requests.map((request) => (
          <ConfirmationCard key={request.id} request={request} canOpenEmployee={canOpenEmployee}>
            <DepartureConfirmationActions requestId={request.id} />
          </ConfirmationCard>
        ))}
      </section>}
    {controls.total > 0 && (
      <PaginationControls standalone basePath="/approvals/out-office/departures" params={{ employeeId }} {...controls} />
    )}
  </div>;
}
