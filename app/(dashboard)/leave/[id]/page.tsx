import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import { notFound, redirect } from "next/navigation";
import { requireAuth, canAccessUserData } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/validation/uuid";
import {
  getLeaveRequestById,
  getLeaveApprovalHistory,
  getLeaveDocumentMetadataById,
} from "@/lib/leave/queries";
import { evaluateLeaveApproval } from "@/lib/leave/workflow";
import {
  getSafeUserById,
  hasActiveManagerForDepartment,
} from "@/lib/db/queries/users";
import StatusBadge from "@/components/shared/status-badge";
import { leaveStatusDisplay } from "@/lib/requests/status-display";
import LeaveDocumentForm from "@/components/leave/leave-document-form";
import ApprovalActions from "@/components/leave/approval-actions";
import PendingLeaveEditor, {
  type LeaveEditorMode,
} from "@/components/leave/pending-request-editor";
import CancelCompletedRequest from "@/components/requests/cancel-completed-request";
import CancelledRequestNotice from "@/components/requests/cancelled-request-notice";
import {
  canCancelCompletedRequest,
  getRequestCancellation,
} from "@/lib/requests/cancel-completed";
import RequestHistoryTimeline from "@/components/requests/request-history-timeline";
import { getRequestChangeHistory } from "@/lib/admin/queries";
import { formatDateTimeVN, formatDateVN, formatIsoDateRangeVN } from "@/lib/date-time";
import { formatLeavePeriod } from "@/lib/leave/day-part";
import { getMonthlyLeaveHistoryForRequests } from "@/lib/leave/monthly-history";
import MonthlyLeaveHistory from "@/components/leave/monthly-leave-history";
import { canApproveWorkflowRequests, hasRole } from "@/lib/auth/roles";
import Link from "next/link";
import {
  Clock,
  FileText,
  ArrowLeft,
  CheckCircle,
  ShieldAlert,
} from "lucide-react";

export const metadata = {
  title: "Chi tiết đơn nghỉ phép",
};

export default async function LeaveDetailPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const currentUser = await requireAuth();
  if (!isUuid(params.id)) notFound();
  const request = await getLeaveRequestById(params.id);

  if (!request) {
    notFound();
  }

  const applicant = await getSafeUserById(request.employee_id);
  if (!applicant) {
    notFound();
  }

  // Kiểm tra quyền xem: Chỉ chủ đơn hoặc người có thẩm quyền quản lý mới được xem
  const isOwner = currentUser.id === request.employee_id;
  const hasManagerialAccess = canAccessUserData(currentUser, applicant);

  if (!isOwner && !hasManagerialAccess) {
    redirect("/leave");
  }

  const documentMetadata = await getLeaveDocumentMetadataById(request.id);
  const [history, changeHistory, cancellation] = await Promise.all([
    getLeaveApprovalHistory(request.id),
    getRequestChangeHistory("LEAVE", request.id),
    request.status === "CANCELLED"
      ? getRequestCancellation("LEAVE", request.id)
      : Promise.resolve(null),
  ]);

  // Kế toán chỉ xem (chỉ đọc), không duyệt.
  const isReadOnly =
    hasRole(currentUser, "ACCOUNTANT") &&
    !canApproveWorkflowRequests(currentUser);
  const directorDirectApproval =
    hasRole(currentUser, "DIRECTOR") &&
    request.status === "PENDING" &&
    !(await hasActiveManagerForDepartment(applicant.department_id));
  const approvalEvaluation = isReadOnly
    ? { allowed: false }
    : evaluateLeaveApproval(
        currentUser,
        applicant,
        request.status,
        request.requires_director_approval,
        directorDirectApproval,
      );
  const canApproveNow = approvalEvaluation.allowed;
  // Người đang duyệt đơn cần GĐ duyệt: xem nhân viên đã nghỉ những ngày nào trong tháng.
  const monthlyHistory =
    canApproveNow && request.requires_director_approval
      ? (await getMonthlyLeaveHistoryForRequests([request])).get(request.id)
      : undefined;
  // Chủ đơn: sửa/huỷ đơn chờ duyệt, hoặc cập nhật đơn đã hoàn tất (bất cứ lúc nào, duyệt lại theo luồng).
  const editorMode: LeaveEditorMode | null = !isOwner
    ? null
    : request.is_revision &&
        (request.status === "PENDING" || request.status === "APPROVED_BY_LEAD")
      ? "REVISION_PENDING"
      : request.status === "PENDING"
        ? "PENDING"
        : request.status === "COMPLETED" ||
            request.status === "WAITING_FOR_DOC"
          ? "REVISE"
          : null;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Nút quay lại */}
      <div className="flex items-center justify-between">
        <Link
          href="/leave"
          className="inline-flex min-h-11 items-center text-xs font-medium text-slate-600 hover:text-slate-900 mouse:min-h-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
          Quay lại danh sách
        </Link>
        <StatusBadge {...leaveStatusDisplay(request.status)} />
      </div>

      {/* Thông tin chính của đơn */}
      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              Đơn xin nghỉ phép #{request.id.slice(0, 8)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tạo lúc {formatDateTimeVN(request.created_at)}
            </p>
            <Link
              href={`/leave/${request.id}/form`}
              className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-brand underline hover:text-brand-dark mouse:min-h-0"
            >
              <FileText className="mr-1.5 h-3.5 w-3.5" />
              Xem đơn theo mẫu (có chữ ký)
            </Link>
          </div>

          {(canApproveNow || isReadOnly) && (
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                Thao tác xử lý đơn:
              </p>
              {isReadOnly ? (
                <p className="text-xs text-slate-500 italic">
                  Tài khoản Kế toán chỉ xem (chỉ đọc), không phê duyệt.
                </p>
              ) : (
                <ApprovalActions requestId={request.id} />
              )}
            </div>
          )}
        </div>

        {/* Thông báo trạng thái đặc biệt */}
        {request.is_revision && (
          <div className="p-4 bg-sky-50 border border-sky-200 rounded-lg space-y-1">
            <div className="flex items-center gap-2 text-sky-900 font-semibold text-sm">
              <Clock className="w-4 h-4 text-sky-600" />
              Đơn cập nhật – đang chờ duyệt lại
            </div>
            <p className="text-xs text-sky-800">
              Đơn này đã được duyệt trước đó và vừa được người nộp cập nhật. Nếu
              bản cập nhật bị từ chối, đơn sẽ được giữ nguyên như bản đã duyệt.
              Xem phần lịch sử để so sánh nội dung trước và sau khi cập nhật.
            </p>
          </div>
        )}

        {request.status === "CANCELLED" && (
          <CancelledRequestNotice cancellation={cancellation} />
        )}

        {request.status === "REJECTED" && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg space-y-1">
            <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Đơn nghỉ phép này đã bị từ chối
            </div>
            <p className="text-xs text-rose-700">
              <span className="font-medium">Người từ chối:</span>{" "}
              {request.approver_name || "Người quản lý"}
            </p>
            <p className="text-xs text-rose-700">
              <span className="font-medium">Lý do từ chối:</span>{" "}
              {request.rejection_reason || "Không có lý do chi tiết"}
            </p>
          </div>
        )}

        {request.status === "WAITING_FOR_DOC" && (
          <div className="p-4 bg-violet-50 border border-violet-200 rounded-lg space-y-1">
            <div className="flex items-center gap-2 text-violet-900 font-semibold text-sm">
              <Clock className="w-4 h-4 text-violet-600" />
              Đơn đã được phê duyệt đầy đủ các cấp
            </div>
            <p className="text-xs text-violet-700">
              {isOwner
                ? "Đơn đã được duyệt. Nộp ảnh hoặc PDF giấy xin nghỉ phép đã ký để chuyển đơn sang hoàn tất."
                : "Đơn đã được duyệt và đang chờ chủ đơn nộp giấy đã ký."}
            </p>
          </div>
        )}

        {request.status === "WAITING_FOR_DOC" && isOwner && (
          <LeaveDocumentForm requestId={request.id} />
        )}

        {request.status === "COMPLETED" && !documentMetadata && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
            <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              Đơn đã được ký duyệt điện tử đầy đủ
            </div>
            <p className="text-xs text-emerald-700">
              Không cần in và nộp giấy. Mở “Xem đơn theo mẫu” để xem hoặc tải
              bản đơn có chữ ký.
            </p>
          </div>
        )}

        {(request.status === "COMPLETED" || request.status === "CANCELLED") && documentMetadata && (
          <div className="flex flex-col gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-xs sm:flex-row sm:items-center sm:justify-between">
            <div>
              <p className="font-semibold text-emerald-900">
                Giấy nghỉ phép đã nộp
              </p>
              <p className="mt-1 text-emerald-800">
                {documentMetadata.document_file_name} ·{" "}
                {formatDateTimeVN(documentMetadata.document_uploaded_at)}
              </p>
            </div>
            <a
              href={`/api/leave/${request.id}/document`}
              className="font-semibold text-emerald-800 underline hover:text-emerald-950"
            >
              Tải giấy đã nộp
            </a>
          </div>
        )}

        {/* Lưới thông tin chi tiết */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
          <div className="space-y-3">
            <h3 className="font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
              Thông tin nhân sự
            </h3>
            <div className="bg-slate-50 p-4 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Họ và tên:</span>
                <EmployeeRequestsLink
                  kind="leave"
                  employeeId={request.employee_id}
                  name={request.employee_name}
                  enabled={canViewRequestScope(currentUser) && request.employee_id !== currentUser.id}
                  className="font-semibold text-slate-900"
                />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Chức vụ:</span>
                <span className="font-medium text-slate-700">
                  {request.employee_role}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Phòng ban:</span>
                <span className="text-slate-700">
                  {request.department_name || "Chưa phân bổ"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Nhóm (Team):</span>
                <span className="text-slate-700">
                  {request.team_name || "Chưa phân bổ"}
                </span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <h3 className="font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
              Chi tiết kỳ nghỉ
            </h3>
            <div className="bg-slate-50 p-4 rounded-lg space-y-2">
              <div className="flex items-start justify-between gap-3">
                <span className="shrink-0 text-slate-500">Khoảng thời gian:</span>
                <span className="min-w-0 text-right font-semibold text-slate-900">
                  {formatIsoDateRangeVN(request.start_date, request.end_date)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Số ngày làm việc:</span>
                <span className="font-bold text-blue-700 text-sm">
                  {request.duration_days} ngày
                </span>
              </div>
              <div className="flex items-start justify-between gap-3">
                <span className="shrink-0 text-slate-500">Buổi nghỉ:</span>
                <span className="min-w-0 text-right text-slate-700">
                  {formatLeavePeriod(
                    request.start_date,
                    request.end_date,
                    request.start_day_part,
                    request.end_day_part,
                  )}
                </span>
              </div>
              {/* Giá trị dài: chỉ xếp ngang từ xl, dưới đó (kể cả lưới 2 cột 640–1279) xếp dọc cho đủ rộng. */}
              <div className="flex flex-col gap-1 xl:flex-row xl:items-start xl:justify-between xl:gap-4">
                <span className="shrink-0 text-slate-500">Quy trình duyệt:</span>
                <span className="min-w-0 text-slate-700 xl:text-right">
                  {hasRole(applicant, "DIRECTOR")
                    ? "Người quản lý trực tiếp duyệt một lần (không có bước Giám đốc tự duyệt)"
                    : request.requires_director_approval
                      ? "Trưởng phòng → Giám đốc, hoặc Giám đốc duyệt trực tiếp (do số ngày nghỉ hoặc tổng nghỉ trong tháng)"
                      : "1 cấp: Trưởng phòng (Giám đốc có nhánh duyệt trực tiếp dự phòng)"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Cập nhật lần cuối:</span>
                <span className="text-slate-700">
                  {formatDateVN(request.updated_at)}
                </span>
              </div>
            </div>
          </div>
        </div>

        <MonthlyLeaveHistory summaries={monthlyHistory} />

        {/* Lý do nghỉ */}
        <div className="space-y-2">
          <h3 className="font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
            Lý do xin nghỉ phép
          </h3>
          <div className="p-4 bg-slate-50 rounded-lg text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
            {request.reason || "Không có lý do cụ thể."}
          </div>
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 pt-4">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
            Số điện thoại liên hệ
          </span>
          <span className="text-sm font-bold text-slate-800">
            {request.contact_phone || "Chưa cung cấp"}
          </span>
        </div>
      </div>

      {editorMode && (
        <PendingLeaveEditor
          key={editorMode}
          mode={editorMode}
          canEdit={editorMode === "REVISE" || request.status === "PENDING"}
          request={{
            id: request.id,
            start_date: request.start_date,
            end_date: request.end_date,
            start_day_part: request.start_day_part,
            end_day_part: request.end_day_part,
            contact_phone: request.contact_phone,
            reason: request.reason,
          }}
        />
      )}
      {canCancelCompletedRequest(currentUser, "LEAVE", request) && (
        <CancelCompletedRequest requestType="LEAVE" requestId={request.id} />
      )}
      <RequestHistoryTimeline changes={changeHistory} approvals={history} />
    </div>
  );
}
