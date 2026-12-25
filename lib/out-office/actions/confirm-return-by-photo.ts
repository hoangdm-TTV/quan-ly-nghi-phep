"use server";

import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyOutOfficeAccountantsOfReturnPhoto,
  settleNotifications,
} from "@/lib/notifications/push";
import { isUuid } from "@/lib/validation/uuid";
import type { OutOfficeActionState } from "../action-state";
import { recordOutOfficeApprovalHistory } from "../request-store";
import {
  detectReturnPhotoType,
  getReturnPhotoWarning,
  MAX_RETURN_PHOTO_SIZE,
  minutesBetweenDates,
  readPhotoTakenAt,
  type PhotoTimeSource,
  type ReturnPhotoType,
} from "../return-photo";
import { revalidateReturnedOutOffice } from "../revalidate";
import { readWatermarkTakenAt } from "../watermark-time";
import type { OutOfficeStatus } from "../workflow";

const NOT_WAITING_ERROR = "Đơn này không còn chờ xác nhận đã quay lại.";

type ReturnPhoto = {
  bytes: Buffer;
  type: ReturnPhotoType;
  takenAt: Date | null;
  timeSource: PhotoTimeSource | null;
};

/** Kiểm tra tệp gửi lên: dung lượng và loại ảnh theo byte đầu tệp. */
async function readPhotoFile(
  value: FormDataEntryValue | null,
): Promise<{ error: string } | Pick<ReturnPhoto, "bytes" | "type">> {
  if (!value || typeof value === "string") {
    return { error: "Vui lòng chọn ảnh Timemark." };
  }
  if (value.size <= 0 || value.size > MAX_RETURN_PHOTO_SIZE) {
    return { error: "Ảnh phải có dung lượng từ 1 byte đến 5MB." };
  }
  let bytes: Buffer;
  try {
    bytes = Buffer.from(await value.arrayBuffer());
  } catch {
    return { error: "Không đọc được ảnh. Vui lòng thử lại." };
  }
  const type = detectReturnPhotoType(bytes);
  if (!type) return { error: "Chỉ nhận ảnh JPEG hoặc PNG." };
  return { bytes, type };
}

/**
 * Kiểm tra nhanh trước khi đọc giờ in trên ảnh (gọi Gemini vài giây) để không tốn lượt
 * cho đơn không hợp lệ; completeWithPhoto vẫn kiểm tra lại có khoá dòng.
 */
async function isWaitingForReturn(requestId: string, userId: string): Promise<boolean> {
  const result = await query<{
    employee_id: string;
    status: OutOfficeStatus;
    request_kind: string;
  }>("SELECT employee_id, status, request_kind FROM out_office_requests WHERE id = $1", [
    requestId,
  ]);
  const request = result.rows[0];
  return (
    request?.employee_id === userId &&
    request.request_kind === "OUTING" &&
    request.status === "APPROVED"
  );
}

/** Giờ chụp: EXIF trước; ảnh mất EXIF thì đọc giờ Timemark in trên ảnh. */
async function resolveTakenAt(
  bytes: Buffer,
  type: ReturnPhotoType,
): Promise<Pick<ReturnPhoto, "takenAt" | "timeSource">> {
  const exifTime = await readPhotoTakenAt(bytes);
  if (exifTime) return { takenAt: exifTime, timeSource: "EXIF" };
  const watermarkTime = await readWatermarkTakenAt(bytes, type, new Date()).catch((error) => {
    console.error("[Return Photo Watermark Error]", error);
    return null;
  });
  return { takenAt: watermarkTime, timeSource: watermarkTime ? "WATERMARK" : null };
}

/** Khoá đơn, kiểm tra lại và trả về giờ Bảo vệ xác nhận ra. */
async function lockForReturnPhoto(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<{ error: string } | { departedAt: Date }> {
  const result = await client.query<{
    employee_id: string;
    status: OutOfficeStatus;
    request_kind: string;
    actual_departure_at: Date | null;
  }>(
    `SELECT employee_id, status, request_kind, actual_departure_at
       FROM out_office_requests
      WHERE id = $1
      FOR UPDATE`,
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return { error: "Không tìm thấy đơn xin ra ngoài." };
  if (request.employee_id !== userId) {
    return { error: "Chỉ người tạo đơn mới được tải ảnh xác nhận về." };
  }
  if (request.request_kind !== "OUTING" || request.status !== "APPROVED") {
    return { error: NOT_WAITING_ERROR };
  }
  if (!request.actual_departure_at) {
    return {
      error: "Bảo vệ cần xác nhận thời điểm ra ngoài trước khi bạn tải ảnh xác nhận về.",
    };
  }
  return { departedAt: request.actual_departure_at };
}

/** Lưu ảnh, hoàn tất đơn; trả về cảnh báo về giờ chụp (nếu có) cho Kế toán. */
async function completeWithPhoto(
  client: PoolClient,
  requestId: string,
  userId: string,
  photo: ReturnPhoto,
): Promise<{ error: string } | { warning: string | null }> {
  const locked = await lockForReturnPhoto(client, requestId, userId);
  if ("error" in locked) return locked;

  const { takenAt } = photo;
  const updated = await client.query<{ actual_return_at: Date }>(
    `UPDATE out_office_requests
        SET status = 'COMPLETED',
            actual_return_at = NOW(),
            return_method = 'PHOTO',
            return_photo_data = $2,
            return_photo_type = $3,
            return_photo_taken_at = $4,
            return_photo_time_source = $5,
            updated_at = NOW()
      WHERE id = $1 AND status = 'APPROVED'
      RETURNING actual_return_at`,
    [requestId, photo.bytes, photo.type, takenAt, photo.timeSource],
  );
  const returnedAt = updated.rows[0]?.actual_return_at;
  if (!returnedAt) return { error: "Đơn đã được xử lý. Vui lòng tải lại trang." };

  const warning = getReturnPhotoWarning({
    hasTakenAt: Boolean(takenAt),
    takenBeforeDeparture: Boolean(takenAt && takenAt < locked.departedAt),
    gapMinutes: takenAt ? minutesBetweenDates(returnedAt, takenAt) : null,
  });
  await recordOutOfficeApprovalHistory(client, {
    requestId,
    approverId: userId,
    action: "RETURN_PHOTO",
    comment: warning,
  });
  return { warning };
}

/**
 * Nhân viên tự xác nhận đã về bằng ảnh Timemark. Lưu giờ máy chủ lúc nhận ảnh + giờ chụp;
 * giờ về dùng để tính lấy giờ chụp nếu hợp lệ (xem RETURN_AT_SQL trong time-deviation.ts).
 * Tải xong đơn tự hoàn tất và báo Kế toán.
 */
export async function confirmReturnByPhotoAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  const requestId = formData.get("requestId");
  if (!isUuid(requestId)) return { error: "Mã đơn không hợp lệ." };
  const file = await readPhotoFile(formData.get("photo"));
  if ("error" in file) return file;
  if (!(await isWaitingForReturn(requestId, currentUser.id))) {
    return { error: NOT_WAITING_ERROR };
  }
  const photo = { ...file, ...(await resolveTakenAt(file.bytes, file.type)) };

  let warning: string | null;
  try {
    const result = await withTransaction((client) =>
      completeWithPhoto(client, requestId, currentUser.id, photo),
    );
    if ("error" in result) return result;
    warning = result.warning;
  } catch (error) {
    console.error("[Confirm Out Office Return Photo Error]", error);
    return { error: "Không thể tải ảnh lúc này. Vui lòng thử lại sau." };
  }

  revalidateReturnedOutOffice(requestId);
  await settleNotifications(requestId, {
    accountants: notifyOutOfficeAccountantsOfReturnPhoto(requestId, warning),
  });
  return { success: true };
}
