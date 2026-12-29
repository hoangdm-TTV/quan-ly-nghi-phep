import { isUuid } from "@/lib/validation/uuid";
import QueueEmployeeFilter from "@/components/requests/queue-employee-filter";
import { uniqueEmployees } from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import { requireAuth } from "@/lib/auth/permissions";
import { canConfirmOutOfficeReturns } from "@/lib/auth/roles";
import {
  getPendingOutOfficeReturnConfirmationCount,
  getPendingOutOfficeReturnConfirmations,
} from "@/lib/out-office/queries";
import EmptyState from "@/components/shared/empty-state";
import ConfirmationCard from "@/components/requests/confirmation-card";
import QueueTabs from "@/components/requests/queue-tabs";
import ReturnConfirmationActions from "@/components/out-office/return-confirmation-actions";
import { redirect } from "next/navigation";
import { Clock } from "lucide-react";
import SimplePagination from "@/components/shared/simple-pagination";
import { ConfirmationQueueHeader } from "@/components/requests/queue-page-header";

export const metadata = {
  title: "Xác nhận nhân viên đã về | Tri Thức Việt",
};

export default async function OutOfficeReturnConfirmationsPage(
  props: {
    searchParams?: Promise<{ page?: string; employeeId?: string }>;
  }
) {
  const searchParams = await props.searchParams;
  const user = await requireAuth();
  if (!canConfirmOutOfficeReturns(user)) redirect("/");

  const pageSize = 25;
  const pageNumber = Math.max(
    1,
    Math.min(100000, Number(searchParams?.page) || 1),
  );
  const employeeId = isUuid(searchParams?.employeeId)
    ? searchParams.employeeId
    : undefined;
  const canOpenEmployee = canViewRequestScope(user);
  const [requests, total, queueAll] = await Promise.all([
    getPendingOutOfficeReturnConfirmations(
      user,
      { limit: pageSize, offset: (pageNumber - 1) * pageSize },
      employeeId,
    ),
    getPendingOutOfficeReturnConfirmationCount(user),
    getPendingOutOfficeReturnConfirmations(user),
  ]);
  const hasNextPage = requests.length > pageSize;
  const pendingRequests = requests.slice(0, pageSize);

  return (
    <div className="space-y-3 sm:space-y-6">
      <QueueTabs user={user} current="returns" />
      <ConfirmationQueueHeader
        title="Giấy ra ngoài chờ xác nhận"
        description="Xác nhận khi nhân viên đã quay lại làm việc. Giờ về lấy theo lúc bấm; về vào giờ khác thì mở phần bên dưới nút để nhập."
        badge={<>{total} đơn chờ xác nhận</>}
      />

      {queueAll.length > 0 && (
        <QueueEmployeeFilter
          action="/approvals/out-office/returns"
          employeeId={employeeId}
          users={uniqueEmployees(queueAll)}
        />
      )}

      {pendingRequests.length === 0 ? (
        <EmptyState icon={Clock} tone="brand" title="Không có giấy ra ngoài chờ xác nhận" />
      ) : (
        <section className="space-y-3 sm:space-y-4">
          {pendingRequests.map((request) => (
            <ConfirmationCard key={request.id} request={request} canOpenEmployee={canOpenEmployee}>
              <ReturnConfirmationActions requestId={request.id} />
            </ConfirmationCard>
          ))}
        </section>
      )}

      <SimplePagination
        page={pageNumber}
        hasNext={hasNextPage}
        hrefFor={(p) => `/approvals/out-office/returns?${new URLSearchParams({ page: String(p), ...(employeeId ? { employeeId } : {}) }).toString()}`}
        summary={<>Trang {pageNumber} · {total} đơn chờ xác nhận</>}
      />
    </div>
  );
}
