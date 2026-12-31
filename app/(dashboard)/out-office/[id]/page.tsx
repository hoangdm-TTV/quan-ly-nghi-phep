import EmployeeRequestsLink from "@/components/requests/employee-requests-link";
import { canViewRequestScope } from "@/lib/auth/roles";
import { notFound, redirect } from "next/navigation";
import { requireAuth } from "@/lib/auth/permissions";
import { isUuid } from "@/lib/validation/uuid";
import {
  getOutOfficeRequestById,
  getOutOfficeApprovalHistory,
  getOutOfficeViewAccess,
} from "@/lib/out-office/queries";
import { getSafeUserById } from "@/lib/db/queries/users";
import {
  canChangeApprovedEarlyDeparture,
  canTeamLeadCancelOutOffice,
  evaluateOutOfficeApproval,
} from "@/lib/out-office/workflow";
import TeamLeadCancelRequest from "@/components/out-office/team-lead-cancel-request";
import ApprovedEarlyDepartureActions from "@/components/out-office/approved-early-departure-actions";
import StatusBadge from "@/components/shared/status-badge";
import { outOfficeStatusDisplay } from "@/lib/requests/status-display";
import OutOfficeApprovalActions from "@/components/out-office/approval-actions";
import ReturnConfirmationActions from "@/components/out-office/return-confirmation-actions";
import DepartureConfirmationActions from "@/components/out-office/departure-confirmation-actions";
import ReturnPhotoUpload from "@/components/out-office/return-photo-upload";
import PhotoConsentForm from "@/components/photos/consent-form";
import { getReturnPhotoWarning } from "@/lib/out-office/return-photo";
import { getPhotoConsent } from "@/lib/photos/queries";
import PendingOutOfficeEditor from "@/components/out-office/pending-request-editor";
import RequestHistoryTimeline from "@/components/requests/request-history-timeline";
import { getRequestChangeHistory } from "@/lib/admin/queries";
import CancelCompletedRequest from "@/components/requests/cancel-completed-request";
import CancelledRequestNotice from "@/components/requests/cancelled-request-notice";
import {
  canCancelCompletedRequest,
  getRequestCancellation,
} from "@/lib/requests/cancel-completed";
import { formatDateTimeVN, formatIsoDateVN } from "@/lib/date-time";
import TimeDeviationBadge, { OvertimeBadges } from "@/components/out-office/time-deviation-badge";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";
import Link from "next/link";
import {
  ArrowLeft,
  CheckCircle,
  ShieldAlert,
  Briefcase,
  UserCheck,
  FileText,
} from "lucide-react";

export const metadata = {
  title: "Chi tiết đơn ra ngoài",
};

export default async function OutOfficeDetailPage(
  props: {
    params: Promise<{ id: string }>;
  }
) {
  const params = await props.params;
  const currentUser = await requireAuth();
  if (!isUuid(params.id)) notFound();
  const request = await getOutOfficeRequestById(params.id);

  if (!request) {
    notFound();
  }

  const applicant = await getSafeUserById(request.employee_id);
  if (!applicant) {
    notFound();
  }

  const { isOwner, canConfirmReturn, canConfirmDeparture, canView } =
    await getOutOfficeViewAccess(currentUser, request, applicant);
  if (!canView) {
    redirect("/out-office");
  }

  const [history, changeHistory, cancellation] = await Promise.all([
    getOutOfficeApprovalHistory(request.id),
    getRequestChangeHistory("OUT_OFFICE", request.id),
    request.status === "CANCELLED"
      ? getRequestCancellation("OUT_OFFICE", request.id)
      : Promise.resolve(null),
  ]);

  const approvalEval = evaluateOutOfficeApproval(
    currentUser,
    applicant,
    request.status,
  );
  const canApproveNow = approvalEval.allowed;
  const hasReturnConfirmation =
    history.some((entry) => entry.action === "RETURN_CONFIRMED");
  const isPhotoReturn = request.return_method === "PHOTO";
  const canUploadReturnPhoto =
    isOwner &&
    request.request_kind === "OUTING" &&
    request.status === "APPROVED" &&
    Boolean(request.actual_departure_at);
  const hasAgreedToPhoto = canUploadReturnPhoto && Boolean(await getPhotoConsent(currentUser.id));
  const returnPhotoWarning = isPhotoReturn
    ? getReturnPhotoWarning({
        hasTakenAt: Boolean(request.return_photo_taken_at),
        takenBeforeDeparture: Boolean(request.return_photo_before_departure),
        gapMinutes: request.return_photo_gap_minutes ?? null,
      })
    : null;

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link
          href="/out-office"
          className="inline-flex min-h-11 items-center text-xs font-medium text-slate-600 hover:text-slate-900 mouse:min-h-0"
        >
          <ArrowLeft className="w-3.5 h-3.5 mr-1.5" />
          Quay lại danh sách
        </Link>
        <StatusBadge {...outOfficeStatusDisplay(request.status, request.request_kind)} />
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 border-b border-slate-100 pb-5">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {request.request_kind === "LATE_ARRIVAL" ? "Khai báo đi muộn" : request.request_kind === "EARLY_DEPARTURE" ? "Đơn xin về sớm" : "Đơn ra ngoài (Gate Pass)"} #{request.id.slice(0, 8)}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tạo lúc {formatDateTimeVN(request.created_at)}
            </p>
            {request.actual_departure_at && (
              <p className="text-xs text-slate-600 mt-1">
                Bảo vệ xác nhận thời điểm rời công ty lúc {formatIsoDateVN(request.actual_departure_at)}
                {request.departure_confirmer_name
                  ? ` · ${request.departure_confirmer_name}`
                  : ""}
                {" "}
                <TimeDeviationBadge prefix="Ra" minutes={request.departure_delta_minutes} />
              </p>
            )}
            <Link
              href={`/out-office/${request.id}/form`}
              className="mt-2 inline-flex min-h-11 items-center text-xs font-semibold text-brand underline hover:text-brand-dark mouse:min-h-0"
            >
              <FileText className="mr-1.5 h-3.5 w-3.5" />
              Xem giấy ra ngoài theo mẫu (có chữ ký)
            </Link>
          </div>

          {canUploadReturnPhoto && (
            <div id="return-photo" className="w-full scroll-mt-20 rounded-lg border border-slate-200 bg-slate-50 p-3 sm:max-w-sm">
              <p className="mb-2 text-xs font-semibold text-slate-700">
                {hasAgreedToPhoto ? "Tự xác nhận đã về bằng ảnh Timemark:" : "Đọc trước khi gửi ảnh Timemark xác nhận đã về:"}
              </p>
              {hasAgreedToPhoto ? <ReturnPhotoUpload requestId={request.id} /> : <PhotoConsentForm />}
            </div>
          )}

          {(canApproveNow || canConfirmReturn || canConfirmDeparture) && (
            <div className="bg-slate-50 p-3 rounded-lg border border-slate-200">
              <p className="text-xs font-semibold text-slate-700 mb-2">
                {canConfirmDeparture
                  ? "Xác nhận thời điểm bắt đầu ra:"
                  : canConfirmReturn
                  ? "Xác nhận nhân viên đã quay lại:"
                  : "Thao tác duyệt đơn:"}
              </p>
              {canConfirmDeparture ? (
                <DepartureConfirmationActions requestId={request.id} />
              ) : canConfirmReturn ? (
                <ReturnConfirmationActions requestId={request.id} />
              ) : (
                <OutOfficeApprovalActions
                  requestId={request.id}
                  currentStatus={request.status}
                />
              )}
            </div>
          )}
        </div>

        {/* Thông báo trạng thái */}
        {request.status === "RECORDED" && request.request_kind === "LATE_ARRIVAL" && (
          <div className="rounded-lg border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">
            Đã ghi nhận giờ đến làm lúc {request.end_time}. Không cần phê duyệt; quản lý đã được thông báo.
          </div>
        )}
        {request.status === "CANCELLED" && (
          <CancelledRequestNotice cancellation={cancellation} />
        )}

        {request.status === "REJECTED" && (
          <div className="p-4 bg-rose-50 border border-rose-200 rounded-lg space-y-1">
            <div className="flex items-center gap-2 text-rose-800 font-semibold text-sm">
              <ShieldAlert className="w-4 h-4 text-rose-600" />
              Đơn ra ngoài đã bị từ chối
            </div>
            <p className="text-xs text-rose-700">
              <span className="font-medium">Người xử lý:</span>{" "}
              {request.approver_name || "Người có thẩm quyền"}
            </p>
            <p className="text-xs text-rose-700">
              <span className="font-medium">Lý do từ chối:</span>{" "}
              {request.rejection_reason || "Không có lý do chi tiết"}
            </p>
          </div>
        )}

        {request.status === "APPROVED" && (
          <div className="p-4 bg-blue-50 border border-blue-200 rounded-lg space-y-1">
            <div className="flex items-center gap-2 text-blue-900 font-semibold text-sm">
              <CheckCircle className="w-4 h-4 text-blue-600" />
              {request.request_kind === "EARLY_DEPARTURE" ? "Đơn về sớm đã được duyệt" : "Đơn đã được duyệt cho phép ra ngoài"}
            </div>
            <p className="text-xs text-blue-700">
              {request.request_kind === "EARLY_DEPARTURE"
                ? "Khi rời công ty, xuất trình đơn đã duyệt cho Bảo vệ xác nhận thời điểm thực tế. Sau đó đơn tự hoàn tất."
                : "Trước khi ra ngoài, hãy xuất trình đơn đã duyệt cho Bảo vệ để xác nhận thời điểm ra thực tế. Khi bạn quay lại, tải ảnh Timemark để tự hoàn tất, hoặc Kế toán / Quản trị hệ thống xác nhận; không cần nộp giấy."}
            </p>
          </div>
        )}

        {request.status === "COMPLETED" && (
          <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-lg space-y-1">
            <div className="flex items-center gap-2 text-emerald-900 font-semibold text-sm">
              <CheckCircle className="w-4 h-4 text-emerald-600" />
              {request.request_kind === "EARLY_DEPARTURE" ? "Đơn về sớm đã hoàn tất" : "Đã hoàn tất quy trình ra ngoài"}
            </div>
            <p className="text-xs text-emerald-700">
              {isPhotoReturn
                ? "Nhân viên đã tự xác nhận quay lại bằng ảnh Timemark."
                : hasReturnConfirmation
                ? "Kế toán đã xác nhận nhân viên quay lại làm việc."
                : request.return_document_file_name
                  ? "Đơn đã hoàn tất theo quy trình cũ; giấy xác nhận đã được nộp."
                  : "Đơn đã hoàn tất."}
            </p>
            {request.actual_return_at && (
              <p className="text-xs font-semibold text-emerald-800">
                {isPhotoReturn
                  ? "Thời điểm tải ảnh xác nhận về:"
                  : hasReturnConfirmation
                  ? "Thời điểm Kế toán xác nhận:"
                  : "Thời điểm nộp giấy / giờ về được ghi nhận:"}{" "}
                {formatIsoDateVN(request.actual_return_at)}
                {(hasReturnConfirmation || isPhotoReturn) && (
                  <>
                    {" "}
                    <TimeDeviationBadge prefix="Về" minutes={request.return_delta_minutes} />
                  </>
                )}
              </p>
            )}
            {(hasReturnConfirmation || isPhotoReturn) && request.effective_return_at && (
              <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-700">
                <span>
                  Giờ về dùng để tính:{" "}
                  <span className="font-semibold">{formatIsoDateVN(request.effective_return_at)}</span>
                </span>
                <OvertimeBadges
                  returnDeltaMinutes={request.return_delta_minutes}
                  countedLate={request.return_counted_late}
                  overtimeMinutes={request.overtime_minutes}
                  overtimeCap={request.overtime_cap_minutes}
                />
              </div>
            )}
            {(hasReturnConfirmation || isPhotoReturn) && (
              <p className="text-xs font-semibold text-slate-700">
                Kế toán chốt thời gian thực tế:{" "}
                {request.actual_duration_minutes !== null &&
                request.actual_duration_minutes !== undefined
                  ? formatMinutesVN(request.actual_duration_minutes)
                  : "— (thiếu giờ Bảo vệ xác nhận ra)"}
              </p>
            )}
            {isPhotoReturn && (
              <div className="space-y-2 pt-1">
                <p className="text-xs text-slate-700">
                  Giờ chụp ảnh:{" "}
                  <span className="font-semibold">
                    {request.return_photo_taken_at
                      ? formatIsoDateVN(request.return_photo_taken_at)
                      : "Không đọc được"}
                  </span>
                  {request.return_photo_taken_at && (
                    <span className="text-slate-500">
                      {" "}
                      ({request.return_photo_time_source === "WATERMARK"
                        ? "đọc từ giờ in trên ảnh"
                        : "theo dữ liệu EXIF của ảnh"})
                    </span>
                  )}
                </p>
                {returnPhotoWarning && (
                  <div className="flex items-start gap-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2.5 text-xs text-amber-800">
                    <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{returnPhotoWarning}</span>
                  </div>
                )}
                {!request.has_return_photo && (
                  <p className="text-xs text-slate-600">Ảnh đã tự xóa vì hết hạn giữ. Giờ chụp và giờ về vẫn được giữ.</p>
                )}
                {request.has_return_photo && (
                  <a
                    href={`/api/out-office/${request.id}/return-photo`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={`/api/out-office/${request.id}/return-photo`}
                      alt="Ảnh Timemark xác nhận đã về"
                      loading="lazy"
                      className="max-h-80 w-full rounded-lg border border-emerald-200 bg-white object-contain sm:w-auto"
                    />
                  </a>
                )}
              </div>
            )}
            {request.return_document_file_name && (
              <a
                href={`/api/out-office/${request.id}/document`}
                className="inline-flex text-xs font-semibold text-emerald-800 underline"
              >
                Tải giấy xác nhận: {request.return_document_file_name}
              </a>
            )}
          </div>
        )}

        {/* Đơn đã huỷ vẫn giữ tệp xác nhận về để đối chiếu */}
        {request.status === "CANCELLED" &&
          (request.has_return_photo || request.return_document_file_name) && (
            <div className="flex flex-wrap gap-x-4 gap-y-2 rounded-lg border border-slate-200 bg-slate-50 p-4 text-xs font-semibold text-emerald-800">
              {request.has_return_photo && (
                <a
                  href={`/api/out-office/${request.id}/return-photo`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="underline"
                >
                  Xem ảnh Timemark xác nhận đã về
                </a>
              )}
              {request.return_document_file_name && (
                <a href={`/api/out-office/${request.id}/document`} className="underline">
                  Tải giấy xác nhận: {request.return_document_file_name}
                </a>
              )}
            </div>
          )}

        {/* Chi tiết */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-xs">
          <div className="space-y-3">
            <h3 className="font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
              Thông tin nhân sự
            </h3>
            <div className="bg-slate-50 p-4 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Họ và tên:</span>
                <EmployeeRequestsLink
                  kind="out-office"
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
              Chi tiết thời gian
            </h3>
            <div className="bg-slate-50 p-4 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Ngày áp dụng:</span>
                <span className="font-semibold text-slate-900">
                  {formatIsoDateVN(request.request_date)}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Khung giờ:</span>
                <span className="font-semibold text-slate-900">
                  {request.start_time} → {request.end_time}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">{request.request_kind === "LATE_ARRIVAL" ? "Thời gian đi muộn trong giờ làm:" : request.request_kind === "EARLY_DEPARTURE" ? "Thời gian về sớm trong giờ làm:" : "Thời lượng trong giờ làm việc:"}</span>
                <span className="font-bold text-blue-700 text-sm">
                  {request.estimated_hours} giờ
                </span>
              </div>
              {request.request_kind === "OUTING" && (
                <div className="flex items-center justify-between">
                  <span className="text-slate-500">Mục đích:</span>
                  <span>
                    {request.reason_type === "WORK" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-blue-50 text-blue-700 border border-blue-200">
                        <Briefcase className="w-3 h-3" /> Việc công
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] font-medium bg-teal-50 text-teal-700 border border-teal-200">
                        <UserCheck className="w-3 h-3" /> Việc riêng
                      </span>
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Lý do */}
        <div className="space-y-2">
          <h3 className="font-semibold text-slate-800 uppercase tracking-wider text-[11px]">
            Nội dung lý do
          </h3>
          <div className="p-4 bg-slate-50 rounded-lg text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
            {request.reason || "Không có lý do cụ thể."}
          </div>
        </div>
      </div>

      {isOwner && request.status === "PENDING" && (
        <PendingOutOfficeEditor
          request={{
            id: request.id,
            request_date: request.request_date,
            start_time: request.start_time,
            end_time: request.end_time,
            request_kind: request.request_kind,
            reason_type: request.reason_type,
            reason: request.reason,
          }}
        />
      )}
      {canChangeApprovedEarlyDeparture(currentUser.id, request) && (
        <ApprovedEarlyDepartureActions
          request={{
            id: request.id,
            start_time: request.start_time,
            end_time: request.end_time,
          }}
        />
      )}
      {canTeamLeadCancelOutOffice(currentUser, applicant, request.status) && (
        <TeamLeadCancelRequest
          requestId={request.id}
          kindLabel={
            request.request_kind === "LATE_ARRIVAL"
              ? "khai báo đi muộn"
              : request.request_kind === "EARLY_DEPARTURE"
                ? "đơn về sớm"
                : "đơn ra ngoài"
          }
        />
      )}
      {canCancelCompletedRequest(currentUser, "OUT_OFFICE", request) && (
        <CancelCompletedRequest requestType="OUT_OFFICE" requestId={request.id} />
      )}
      <RequestHistoryTimeline changes={changeHistory} approvals={history} />
    </div>
  );
}
