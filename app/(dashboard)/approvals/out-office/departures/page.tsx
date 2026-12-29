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
import SimplePagination from "@/components/shared/simple-pagination";
import { ConfirmationQueueHeader } from "@/components/requests/queue-page-header";

export const metadata = { title: "Xác nhận nhân viên bắt đầu ra | Tri Thức Việt" };

export default async function OutOfficeDepartureConfirmationsPage(props: { searchParams?: Promise<{ page?: string; employeeId?: string }> }) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canConfirmOutOfficeDepartures(user)) redirect("/");
  const pageSize = 25;
  const page = Math.max(1, Math.min(100000, Number(searchParams?.page) || 1));
  const employeeId = isUuid(searchParams?.employeeId) ? searchParams.employeeId : undefined;
  const canOpenEmployee = canViewRequestScope(user);
  const [rows, total, queueAll] = await Promise.all([
    getPendingOutOfficeDepartureConfirmations(user, { limit: pageSize, offset: (page - 1) * pageSize }, employeeId),
    getPendingOutOfficeDepartureConfirmationCount(user),
    getPendingOutOfficeDepartureConfirmations(user),
  ]);
  const hasNext = rows.length > pageSize;
  const requests = rows.slice(0, pageSize);
  return <div className="space-y-3 sm:space-y-6">
    <QueueTabs user={user} current="departures" />
    <ConfirmationQueueHeader
      title="Đơn ra ngoài chờ Bảo vệ xác nhận"
      description="Xác nhận vào thời điểm nhân viên thực tế bắt đầu ra ngoài; hệ thống tự ghi nhận giờ và người xác nhận."
      badge={<>{total} đơn chờ xác nhận</>}
    />
    {queueAll.length > 0 && (
      <QueueEmployeeFilter action="/approvals/out-office/departures" employeeId={employeeId} users={uniqueEmployees(queueAll)} />
    )}
    {!requests.length ? <EmptyState icon={Clock} tone="brand" title="Không có đơn chờ xác nhận" /> :
      <section className="space-y-3 sm:space-y-4">
        {requests.map((request) => (
          <ConfirmationCard key={request.id} request={request} canOpenEmployee={canOpenEmployee}>
            <DepartureConfirmationActions requestId={request.id} />
          </ConfirmationCard>
        ))}
      </section>}
    <SimplePagination page={page} hasNext={hasNext} hrefFor={(p) => `/approvals/out-office/departures?${new URLSearchParams({ page: String(p), ...(employeeId ? { employeeId } : {}) }).toString()}`} summary={<>Trang {page} · {total} đơn chờ xác nhận</>} />
  </div>;
}
