import { CheckCircle, ShieldAlert } from "lucide-react";
import TimeDeviationBadge, { OvertimeBadges } from "@/components/out-office/time-deviation-badge";
import { formatIsoDateVN } from "@/lib/date-time";
import type { OutOfficeDetail } from "@/lib/out-office/queries";
import { getReturnPhotoWarning } from "@/lib/out-office/return-photo";
import { formatMinutesVN } from "@/lib/out-office/time-deviation";

/** Thông báo đơn ra ngoài / về sớm đã hoàn tất: cách xác nhận về, giờ thực tế và ảnh Timemark. */
export default function CompletedOutOfficeNotice({
  request,
  hasReturnConfirmation,
}: {
  request: OutOfficeDetail;
  /** Kế toán (không phải ảnh Timemark) đã xác nhận nhân viên quay lại. */
  hasReturnConfirmation: boolean;
}) {
  const isPhotoReturn = request.return_method === "PHOTO";
  const returnPhotoWarning = isPhotoReturn
    ? getReturnPhotoWarning({
        hasTakenAt: Boolean(request.return_photo_taken_at),
        takenBeforeDeparture: Boolean(request.return_photo_before_departure),
        gapMinutes: request.return_photo_gap_minutes ?? null,
      })
    : null;

  return (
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
  );
}
