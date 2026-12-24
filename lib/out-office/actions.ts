"use server";

import { z } from "zod";
import type { PoolClient } from "pg";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { pool } from "@/lib/db/pool";
import { requireAuth } from "@/lib/auth/permissions";
import {
  canApproveOutOfficeRequests,
  canConfirmOutOfficeDepartures,
  canSubmitPersonalRequests,
} from "@/lib/auth/roles";
import { hasRole } from "@/lib/auth/roles";
import { getSafeUserById } from "@/lib/db/queries/users";
import {
  calculateEstimatedHours,
  MAX_LIMITED_OUT_OFFICE_HOURS,
} from "./calculator";
import {
  canChangeApprovedEarlyDeparture,
  canTeamLeadCancelOutOffice,
  evaluateOutOfficeApproval,
  evaluateOutOfficeRejection,
  OutOfficeStatus,
} from "./workflow";
import {
  notifyDirectorsOfNewOutOffice,
  notifyOutOfficeLateArrival,
  notifyOutOfficeSecurityOfApprovedRequest,
  notifyOutOfficeAccountantsOfReturnConfirmation,
  notifyOutOfficeAccountantsOfReturnPhoto,
  notifyOutOfficeApprovers,
  notifyOutOfficeRequester,
  notifyRequestCancelled,
  getOutOfficeTeamLeadInfo,
  notifyTeamLeadsOfOutOffice,
  notifyEarlyDepartureChanged,
  notifyOutOfficeCancelledByTeamLead,
} from "@/lib/notifications/push";
import {
  cancelCompletedInputSchema,
  cancelCompletedRequest,
} from "@/lib/requests/cancel-completed";
import { isUuid } from "@/lib/validation/uuid";
import {
  detectReturnPhotoType,
  getReturnPhotoWarning,
  MAX_RETURN_PHOTO_SIZE,
  minutesBetweenDates,
  readPhotoTakenAt,
  type PhotoTimeSource,
} from "./return-photo";
import { readWatermarkTakenAt } from "./watermark-time";
import {
  recordRequestSignature,
  refreshApplicantSignature,
  resolveSignerSignature,
} from "@/lib/signatures/server";

const createOutOfficeSchema = z.object({
  requestDate: z.string().refine(isRealDate, "Ngày không hợp lệ (dd/mm/yyyy)"),
  requestKind: z.enum(["OUTING", "LATE_ARRIVAL", "EARLY_DEPARTURE"]),
  startTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Giờ bắt đầu không hợp lệ (HH:MM)"),
  endTime: z
    .string()
    .regex(/^\d{2}:\d{2}$/, "Giờ kết thúc không hợp lệ (HH:MM)"),
  reasonType: z.enum(["WORK", "PERSONAL"]).optional(),
  reason: z
    .string()
    .trim()
    .min(5, "Lý do xin ra ngoài phải có ít nhất 5 ký tự")
    .max(1000, "Lý do quá dài"),
});
const approvalInputSchema = z.object({
  requestId: z.string().uuid("Mã đơn không hợp lệ."),
  comment: z
    .string()
    .trim()
    .max(1000, "Ghi chú không được vượt quá 1000 ký tự.")
    .optional(),
});
const rejectionInputSchema = z.object({
  requestId: z.string().uuid("Mã đơn không hợp lệ."),
  rejectionReason: z
    .string()
    .trim()
    .min(5, "Lý do từ chối cần ít nhất 5 ký tự.")
    .max(1000, "Lý do từ chối không được vượt quá 1000 ký tự."),
});
const editOutOfficeSchema = createOutOfficeSchema.omit({ requestKind: true }).extend({
  requestId: z.string().uuid("Mã đơn không hợp lệ."),
});
function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export type OutOfficeActionState = {
  success?: boolean;
  error?: string;
};

/**
 * Server Action: Tạo đơn xin ra ngoài mới
 */
export async function createOutOfficeRequestAction(
  prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  if (!canSubmitPersonalRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền tạo đơn ra ngoài." };
  }

  const rawKind = formData.get("requestKind");
  if (
    rawKind !== "LATE_ARRIVAL" &&
    (!currentUser.manager_id || currentUser.manager_id === currentUser.id)
  ) {
    return { error: "Bạn chưa được gán người duyệt hợp lệ. Vui lòng liên hệ quản trị nhân sự." };
  }

  const rawDate = formData.get("requestDate");
  const rawStartTime = formData.get("startTime");
  const rawEndTime = formData.get("endTime");
  const rawReasonType = formData.get("reasonType");
  const rawReason = formData.get("reason");

  const validated = createOutOfficeSchema.safeParse({
    requestDate: rawDate,
    requestKind: rawKind,
    startTime: rawStartTime,
    endTime: rawEndTime,
    reasonType: rawReasonType ?? undefined,
    reason: rawReason,
  });

  if (!validated.success) {
    return {
      error: validated.error.issues[0]?.message || "Dữ liệu không hợp lệ.",
    };
  }

  const { requestDate, requestKind, startTime, endTime, reason } =
    validated.data;
  if (requestKind === "OUTING" && !validated.data.reasonType) {
    return { error: "Vui lòng chọn mục đích ra ngoài." };
  }
  const reasonType =
    requestKind === "OUTING"
      ? validated.data.reasonType
      : "NOT_APPLICABLE";
  if (!reasonType) return { error: "Vui lòng chọn mục đích ra ngoài." };

  if (
    (requestKind === "LATE_ARRIVAL" && startTime !== "07:30") ||
    (requestKind === "EARLY_DEPARTURE" && endTime !== "18:00")
  ) {
    return { error: "Khung giờ cố định không hợp lệ; vui lòng tải lại biểu mẫu." };
  }

  // 1. Tính số giờ ở server
  let estimatedHours: number;
  try {
    estimatedHours = calculateEstimatedHours(startTime, endTime);
  } catch {
    return { error: "Khoảng thời gian không hợp lệ." };
  }
  if (
    (requestKind !== "OUTING" || reasonType === "PERSONAL") &&
    estimatedHours > MAX_LIMITED_OUT_OFFICE_HOURS
  ) {
    return {
      error:
        "Đơn việc riêng, đi muộn hoặc về sớm không được vượt quá 4 giờ làm việc. Giờ nghỉ trưa và ngoài ca không tính.",
    };
  }

  const signing = await resolveSignerSignature(
    currentUser.id,
    formData.get("signatureData"),
  );
  if (!signing.signature) return { error: signing.error };

  // 2. Kiểm tra trùng + ghi đơn trong cùng transaction để chống race condition
  const client = await pool.connect();
  let requestId: string | undefined;
  try {
    await client.query("BEGIN");
    // Serialize submissions by employee so concurrent requests cannot both pass the overlap check.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      currentUser.id,
    ]);
    const overlapCheck = await client.query(
      `SELECT id FROM out_office_requests
       WHERE employee_id = $1
         AND request_date = $2
         AND status NOT IN ('REJECTED', 'CANCELLED')
         AND start_time < $3
         AND end_time > $4
       LIMIT 1`,
      [currentUser.id, requestDate, endTime, startTime],
    );

    if (overlapCheck.rows.length > 0) {
      await client.query("ROLLBACK");
      return {
        error:
          "Bạn đã có một đơn ra ngoài khác trong cùng khoảng thời gian này.",
      };
    }

    const insertResult = await client.query<{ id: string }>(
      `INSERT INTO out_office_requests
        (employee_id, request_date, start_time, end_time, estimated_hours, request_kind, reason_type, reason, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [
        currentUser.id,
        requestDate,
        startTime,
        endTime,
        estimatedHours,
        requestKind,
        reasonType,
        reason.trim(),
        requestKind === "LATE_ARRIVAL" ? "RECORDED" : "PENDING",
      ],
    );
    requestId = insertResult.rows[0].id;
    await client.query(
      `INSERT INTO request_change_history
        (request_type, request_id, actor_id, action, after_data)
       VALUES ('OUT_OFFICE', $1, $2, 'CREATED', $3::jsonb)`,
      [
        requestId,
        currentUser.id,
        JSON.stringify({
          request_date: requestDate,
          start_time: startTime,
          end_time: endTime,
          estimated_hours: estimatedHours,
          request_kind: requestKind,
          reason_type: reasonType,
          reason: reason.trim(),
          status: requestKind === "LATE_ARRIVAL" ? "RECORDED" : "PENDING",
        }),
      ],
    );
    await recordRequestSignature(client, {
      requestType: "OUT_OFFICE",
      requestId: requestId as string,
      signerRole: "APPLICANT",
      signerId: currentUser.id,
      signerName: currentUser.full_name,
      signature: signing.signature,
    });
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Create Gate Pass Error]", error);
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23514" &&
      "constraint" in error &&
      error.constraint === "out_office_requests_reason_type_check"
    ) {
      return {
        error:
          "Cơ sở dữ liệu chưa được cập nhật loại lý do cho đơn đi muộn/về sớm. Vui lòng chạy migration 008.",
      };
    }
    return {
      error: "Không thể tạo đơn xin ra ngoài lúc này. Vui lòng thử lại sau.",
    };
  } finally {
    client.release();
  }

  if (requestId) {
    if (requestKind === "LATE_ARRIVAL") {
      await notifyOutOfficeLateArrival(requestId).catch((error) => {
        console.error("[Out Office Late Arrival Notification Error]", error);
      });
    } else {
      await notifyOutOfficeApprovers(requestId).catch((error) => {
        console.error("[Out Office Push Notification Error]", error);
      });
      await notifyDirectorsOfNewOutOffice(requestId).catch((error) => {
        console.error("[Out Office Director Notification Error]", error);
      });
    }
    await notifyTeamLeadsOfOutOffice(requestId, "CREATED").catch((error) => {
      console.error("[Out Office Team Lead Notification Error]", error);
    });
  }
  revalidatePath("/out-office");
  redirect("/out-office");
}

/**
 * Server Action: Phê duyệt đơn xin ra ngoài
 */
export async function approveOutOfficeRequestAction(
  prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  if (!canApproveOutOfficeRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền duyệt đơn ra ngoài." };
  }
  const input = approvalInputSchema.safeParse({
    requestId: formData.get("requestId"),
    comment: formData.get("comment") || undefined,
  });
  if (!input.success)
    return {
      error:
        input.error.issues[0]?.message || "Thông tin phê duyệt không hợp lệ.",
    };
  const { requestId } = input.data;
  const comment = input.data.comment || null;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Khóa hàng FOR UPDATE
    const selectRes = await client.query(
      `SELECT id, employee_id, status, approver_id
       FROM out_office_requests 
       WHERE id = $1 
       FOR UPDATE`,
      [requestId],
    );

    if (selectRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy đơn xin ra ngoài." };
    }

    const request = selectRes.rows[0];
    const applicant = await getSafeUserById(request.employee_id);

    if (!applicant) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
    }

    const evaluation = evaluateOutOfficeApproval(
      currentUser,
      applicant,
      request.status as OutOfficeStatus,
    );

    if (!evaluation.allowed || !evaluation.nextStatus || !evaluation.action) {
      await client.query("ROLLBACK");
      return {
        error: evaluation.reason || "Bạn không có thẩm quyền xử lý đơn này.",
      };
    }
    await client.query(
      `UPDATE out_office_requests 
       SET status = $1, approver_id = $2, updated_at = NOW() 
       WHERE id = $3`,
      [evaluation.nextStatus, currentUser.id, requestId],
    );
    await recordRequestSignature(client, {
      requestType: "OUT_OFFICE",
      requestId,
      signerRole:
        evaluation.action === "APPROVED_ADMIN"
          ? "ADMIN"
          : evaluation.action === "APPROVED_DIRECTOR"
            ? "DIRECTOR"
            : "LEAD",
      signerId: currentUser.id,
      signerName: currentUser.full_name,
      signature: null,
    });

    await client.query(
      `INSERT INTO approval_history (request_type, request_id, approver_id, action, comment) 
       VALUES ('OUT_OFFICE', $1, $2, $3, $4)`,
      [requestId, currentUser.id, evaluation.action, comment],
    );

    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Approve Gate Pass Error]", error);
    return { error: "Có lỗi xảy ra khi phê duyệt đơn. Vui lòng thử lại sau." };
  } finally {
    client.release();
  }

  revalidatePath("/approvals/out-office");
  revalidatePath(`/out-office/${requestId}`);
  await Promise.all([
    notifyOutOfficeRequester(requestId, "APPROVED").catch((error) =>
      console.error("[Out Office Requester Push Error]", error),
    ),
    notifyOutOfficeSecurityOfApprovedRequest(requestId).catch((error) =>
      console.error("[Out Office Security Notification Error]", error),
    ),
  ]);
  return { success: true };
}

/** Bảo vệ xác nhận thời điểm nhân viên thực tế bắt đầu ra ngoài. */
export async function confirmOutOfficeDepartureAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  if (!canConfirmOutOfficeDepartures(user))
    return { error: "Chỉ Bảo vệ mới có quyền xác nhận thời điểm ra ngoài." };
  const parsed = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsed.success) return { error: "Mã đơn không hợp lệ." };
  const requestId = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const selected = await client.query<{ employee_id: string; status: OutOfficeStatus; request_kind: string; actual_departure_at: Date | null; is_future: boolean }>(
      `SELECT employee_id, status, request_kind, actual_departure_at,
              request_date > (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS is_future
         FROM out_office_requests WHERE id = $1 FOR UPDATE`, [requestId],
    );
    const request = selected.rows[0];
    if (!request) { await client.query("ROLLBACK"); return { error: "Không tìm thấy đơn." }; }
    if (request.employee_id === user.id) { await client.query("ROLLBACK"); return { error: "Không thể tự xác nhận đơn của mình." }; }
    if (request.status !== "APPROVED" || request.actual_departure_at) {
      await client.query("ROLLBACK");
      return { error: "Đơn chưa được duyệt hoặc thời điểm ra đã được xác nhận." };
    }
    if (request.is_future) {
      await client.query("ROLLBACK");
      return { error: "Chưa đến ngày ra ngoài của đơn này, không thể xác nhận." };
    }
    await client.query(
      `UPDATE out_office_requests
          SET actual_departure_at = NOW(), departure_confirmed_by = $1,
              status = CASE WHEN request_kind = 'EARLY_DEPARTURE' THEN 'COMPLETED' ELSE status END,
              updated_at = NOW()
        WHERE id = $2`,
      [user.id, requestId],
    );
    await client.query(
      "INSERT INTO approval_history (request_type, request_id, approver_id, action, comment) VALUES ('OUT_OFFICE', $1, $2, 'DEPARTURE_CONFIRMED', NULL)",
      [requestId, user.id],
    );
    await client.query("COMMIT");
  } catch (error) {
    try { await client.query("ROLLBACK"); } catch {}
    console.error("[Confirm Out Office Departure Error]", error);
    return { error: "Không thể xác nhận lúc này. Vui lòng thử lại sau." };
  } finally { client.release(); }
  revalidatePath("/approvals/out-office/departures");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/");
  const kindResult = await pool.query<{ request_kind: string }>(
    "SELECT request_kind FROM out_office_requests WHERE id = $1",
    [requestId],
  );
  if (kindResult.rows[0]?.request_kind === "EARLY_DEPARTURE") {
    await notifyOutOfficeRequester(requestId, "COMPLETED").catch((error) =>
      console.error("[Early Departure Completion Notification Error]", error),
    );
  } else {
    await notifyOutOfficeAccountantsOfReturnConfirmation(requestId).catch((error) =>
      console.error("[Out Office Accountant Notification Error]", error),
    );
  }
  return { success: true };
}

/** Giờ về Kế toán nhập lệch lúc bấm quá mức này thì bắt buộc ghi lý do. */
const RETURN_TIME_EDIT_TOLERANCE_MS = 5 * 60_000;

/**
 * Kế toán hoặc Admin xác nhận nhân viên đã quay lại sau khi đơn được duyệt.
 * Có thể nhập giờ về thực tế (khi xác nhận muộn), bắt buộc kèm lý do.
 */
export async function confirmOutOfficeReturnAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  const parsed = approvalInputSchema.safeParse({
    requestId: formData.get("requestId"),
    comment: formData.get("comment") || undefined,
  });
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message || "Thông tin xác nhận không hợp lệ.",
    };
  }
  const { requestId } = parsed.data;
  let comment = parsed.data.comment || null;

  // Kế toán có thể nhập giờ về thực tế (giờ VN) khi xác nhận muộn; bỏ trống = lúc bấm.
  const returnTimeInput = String(formData.get("returnAt") || "").trim();
  let returnAt: Date | null = null;
  if (returnTimeInput) {
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(returnTimeInput)) {
      return { error: "Giờ về không hợp lệ." };
    }
    returnAt = new Date(`${returnTimeInput}:00+07:00`);
    if (Number.isNaN(returnAt.getTime())) {
      return { error: "Giờ về không hợp lệ." };
    }
    if (returnAt.getTime() > Date.now() + 60_000) {
      return { error: "Giờ về không được muộn hơn thời điểm hiện tại." };
    }
    if (Date.now() - returnAt.getTime() > RETURN_TIME_EDIT_TOLERANCE_MS) {
      if (!comment) {
        return { error: "Vui lòng ghi lý do khi chỉnh giờ về khác thời điểm xác nhận." };
      }
      comment = `Giờ về được ghi nhận lúc ${returnTimeInput.replace("T", " ")}. Lý do: ${comment}`;
    } else {
      returnAt = null;
    }
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const requestResult = await client.query<{
      employee_id: string;
      status: OutOfficeStatus;
      request_kind: string;
      approver_id: string | null;
      actual_departure_at: Date | null;
    }>(
      `SELECT employee_id, status, request_kind, approver_id, actual_departure_at
         FROM out_office_requests
        WHERE id = $1
        FOR UPDATE`,
      [requestId],
    );
    const request = requestResult.rows[0];
    if (!request) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy đơn xin ra ngoài." };
    }
    if (request.status !== "APPROVED") {
      await client.query("ROLLBACK");
      return { error: "Đơn này không còn chờ xác nhận đã quay lại." };
    }
    if (request.request_kind !== "OUTING") {
      await client.query("ROLLBACK");
      return { error: "Chỉ đơn ra ngoài cần Kế toán xác nhận khi nhân viên quay lại." };
    }
    if (!request.actual_departure_at) {
      await client.query("ROLLBACK");
      return { error: "Bảo vệ cần xác nhận thời điểm ra ngoài trước khi xác nhận nhân viên đã về." };
    }
    if (returnAt && returnAt.getTime() < new Date(request.actual_departure_at).getTime()) {
      await client.query("ROLLBACK");
      return { error: "Giờ về không được sớm hơn giờ Bảo vệ xác nhận ra." };
    }
    const applicant = await getSafeUserById(request.employee_id);
    if (!applicant) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
    }
    let allowed = false;
    if (hasRole(currentUser, "ADMIN")) {
      allowed = currentUser.id !== request.employee_id;
    } else if (hasRole(currentUser, "ACCOUNTANT")) {
      allowed = currentUser.id !== request.employee_id;
    } else if (
      (hasRole(currentUser, "MANAGER") ||
        hasRole(currentUser, "DIRECTOR")) &&
      applicant.role === "ACCOUNTANT" &&
      request.approver_id === currentUser.id
    ) {
      const accountantCount = await client.query<{ count: number }>(
        `SELECT COUNT(*)::int AS count
           FROM users
          WHERE 'ACCOUNTANT' = ANY(roles)
            AND is_active = TRUE
            AND employment_status = 'ACTIVE'`,
      );
      allowed = Number(accountantCount.rows[0]?.count || 0) === 1;
    }
    if (!allowed) {
      await client.query("ROLLBACK");
      return { error: "Bạn không có quyền xác nhận đơn ra ngoài này." };
    }
    const updateResult = await client.query(
      `UPDATE out_office_requests
          SET status = 'COMPLETED',
              actual_return_at = COALESCE($2::timestamptz, NOW()),
              return_method = 'ACCOUNTANT',
              updated_at = NOW()
        WHERE id = $1 AND status = 'APPROVED'`,
      [requestId, returnAt],
    );
    if (updateResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return { error: "Đơn đã được xử lý. Vui lòng tải lại trang." };
    }
    await client.query(
      `INSERT INTO approval_history
        (request_type, request_id, approver_id, action, comment)
       VALUES ('OUT_OFFICE', $1, $2, 'RETURN_CONFIRMED', $3)`,
      [requestId, currentUser.id, comment],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Confirm Out Office Return Error]", error);
    return {
      error: "Không thể xác nhận đơn lúc này. Vui lòng thử lại sau.",
    };
  } finally {
    client.release();
  }

  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office/returns");
  revalidatePath("/approvals/out-office");
  revalidatePath("/");
  await notifyOutOfficeRequester(requestId, "COMPLETED").catch((error) =>
    console.error("[Out Office Requester Push Error]", error),
  );
  return { success: true };
}

/**
 * Server Action: Nhân viên tự xác nhận đã về bằng ảnh Timemark.
 * Lưu giờ máy chủ lúc nhận ảnh + giờ chụp (EXIF, mất EXIF thì giờ Timemark in trên ảnh
 * do Gemini đọc); giờ về dùng để tính lấy giờ chụp nếu hợp lệ (xem RETURN_AT_SQL trong time-deviation.ts).
 * Tải xong đơn tự hoàn tất và báo Kế toán.
 */
export async function confirmReturnByPhotoAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  const requestId = formData.get("requestId");
  if (typeof requestId !== "string" || !isUuid(requestId)) {
    return { error: "Mã đơn không hợp lệ." };
  }
  const fileValue = formData.get("photo");
  if (!fileValue || typeof fileValue === "string") {
    return { error: "Vui lòng chọn ảnh Timemark." };
  }
  const file = fileValue as File;
  if (file.size <= 0 || file.size > MAX_RETURN_PHOTO_SIZE) {
    return { error: "Ảnh phải có dung lượng từ 1 byte đến 5MB." };
  }
  let photoBytes: Buffer;
  try {
    photoBytes = Buffer.from(await file.arrayBuffer());
  } catch {
    return { error: "Không đọc được ảnh. Vui lòng thử lại." };
  }
  const photoType = detectReturnPhotoType(photoBytes);
  if (!photoType) {
    return { error: "Chỉ nhận ảnh JPEG hoặc PNG." };
  }
  // Kiểm tra nhanh trước khi đọc giờ in trên ảnh (gọi Gemini vài giây) để không tốn lượt
  // cho đơn không hợp lệ; trong transaction bên dưới vẫn kiểm tra lại có khoá dòng.
  const precheck = await pool.query<{ employee_id: string; status: OutOfficeStatus; request_kind: string }>(
    `SELECT employee_id, status, request_kind FROM out_office_requests WHERE id = $1`,
    [requestId],
  );
  const pre = precheck.rows[0];
  if (!pre || pre.employee_id !== currentUser.id || pre.request_kind !== "OUTING" || pre.status !== "APPROVED") {
    return { error: "Đơn này không còn chờ xác nhận đã quay lại." };
  }

  // Giờ chụp: EXIF trước; ảnh mất EXIF thì đọc giờ Timemark in trên ảnh.
  let takenAt = await readPhotoTakenAt(photoBytes);
  let timeSource: PhotoTimeSource | null = takenAt ? "EXIF" : null;
  if (!takenAt) {
    takenAt = await readWatermarkTakenAt(photoBytes, photoType, new Date()).catch((error) => {
      console.error("[Return Photo Watermark Error]", error);
      return null;
    });
    if (takenAt) timeSource = "WATERMARK";
  }

  let warning: string | null = null;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const requestResult = await client.query<{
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
    const request = requestResult.rows[0];
    if (!request) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy đơn xin ra ngoài." };
    }
    if (request.employee_id !== currentUser.id) {
      await client.query("ROLLBACK");
      return { error: "Chỉ người tạo đơn mới được tải ảnh xác nhận về." };
    }
    if (request.request_kind !== "OUTING" || request.status !== "APPROVED") {
      await client.query("ROLLBACK");
      return { error: "Đơn này không còn chờ xác nhận đã quay lại." };
    }
    if (!request.actual_departure_at) {
      await client.query("ROLLBACK");
      return { error: "Bảo vệ cần xác nhận thời điểm ra ngoài trước khi bạn tải ảnh xác nhận về." };
    }
    const updateResult = await client.query<{ actual_return_at: Date }>(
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
      [requestId, photoBytes, photoType, takenAt, timeSource],
    );
    const returnedAt = updateResult.rows[0]?.actual_return_at;
    if (updateResult.rowCount !== 1 || !returnedAt) {
      await client.query("ROLLBACK");
      return { error: "Đơn đã được xử lý. Vui lòng tải lại trang." };
    }
    warning = getReturnPhotoWarning({
      hasTakenAt: Boolean(takenAt),
      takenBeforeDeparture: Boolean(
        takenAt && takenAt < new Date(request.actual_departure_at),
      ),
      gapMinutes: takenAt ? minutesBetweenDates(new Date(returnedAt), takenAt) : null,
    });
    await client.query(
      `INSERT INTO approval_history
        (request_type, request_id, approver_id, action, comment)
       VALUES ('OUT_OFFICE', $1, $2, 'RETURN_PHOTO', $3)`,
      [requestId, currentUser.id, warning],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Confirm Out Office Return Photo Error]", error);
    return { error: "Không thể tải ảnh lúc này. Vui lòng thử lại sau." };
  } finally {
    client.release();
  }

  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office/returns");
  revalidatePath("/approvals/out-office");
  revalidatePath("/");
  await notifyOutOfficeAccountantsOfReturnPhoto(requestId, warning).catch(
    (error) => console.error("[Out Office Return Photo Push Error]", error),
  );
  return { success: true };
}

/**
 * Server Action: Từ chối đơn xin ra ngoài
 */
export async function rejectOutOfficeRequestAction(
  prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  if (!canApproveOutOfficeRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền từ chối đơn ra ngoài." };
  }
  const input = rejectionInputSchema.safeParse({
    requestId: formData.get("requestId"),
    rejectionReason: formData.get("rejectionReason"),
  });
  if (!input.success)
    return {
      error:
        input.error.issues[0]?.message || "Thông tin từ chối không hợp lệ.",
    };
  const { requestId, rejectionReason } = input.data;

  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const selectRes = await client.query(
      `SELECT id, employee_id, status, approver_id
       FROM out_office_requests 
       WHERE id = $1 
       FOR UPDATE`,
      [requestId],
    );

    if (selectRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy đơn xin ra ngoài." };
    }

    const request = selectRes.rows[0];
    const applicant = await getSafeUserById(request.employee_id);

    if (!applicant) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
    }

    const evaluation = evaluateOutOfficeRejection(
      currentUser,
      applicant,
      request.status as OutOfficeStatus,
    );

    if (!evaluation.allowed) {
      await client.query("ROLLBACK");
      return {
        error: evaluation.reason || "Bạn không có thẩm quyền từ chối đơn này.",
      };
    }

    await client.query(
      `UPDATE out_office_requests 
       SET status = 'REJECTED', approver_id = $1, rejection_reason = $2, updated_at = NOW() 
       WHERE id = $3`,
      [currentUser.id, rejectionReason, requestId],
    );

    await client.query(
      `INSERT INTO approval_history (request_type, request_id, approver_id, action, comment) 
       VALUES ('OUT_OFFICE', $1, $2, 'REJECTED', $3)`,
      [requestId, currentUser.id, rejectionReason],
    );

    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Reject Gate Pass Error]", error);
    return { error: "Có lỗi xảy ra khi từ chối đơn. Vui lòng thử lại sau." };
  } finally {
    client.release();
  }

  revalidatePath("/approvals/out-office");
  revalidatePath(`/out-office/${requestId}`);
  await notifyOutOfficeRequester(requestId, "REJECTED").catch((error) =>
    console.error("[Out Office Requester Push Error]", error),
  );
  return { success: true };
}

export async function updatePendingOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = editOutOfficeSchema.safeParse({
    requestId: formData.get("requestId"),
    requestDate: formData.get("requestDate"),
    startTime: formData.get("startTime"),
    endTime: formData.get("endTime"),
    reasonType: formData.get("reasonType") ?? undefined,
    reason: formData.get("reason"),
  });
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message || "Thông tin đơn không hợp lệ.",
    };
  const { requestId, requestDate, startTime, endTime, reason } = parsed.data;
  let hours: number;
  try {
    hours = calculateEstimatedHours(startTime, endTime);
  } catch {
    return { error: "Khoảng giờ không hợp lệ." };
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [user.id]);
    const selected = await client.query(
      `SELECT id, employee_id, status, request_kind, request_date::text AS request_date,
              TO_CHAR(start_time, 'HH24:MI') AS start_time, TO_CHAR(end_time, 'HH24:MI') AS end_time,
              estimated_hours::float AS estimated_hours, reason_type, reason
         FROM out_office_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const current = selected.rows[0];
    if (
      !current ||
      current.employee_id !== user.id ||
      current.status !== "PENDING"
    ) {
      await client.query("ROLLBACK");
      return { error: "Chỉ có thể sửa đơn đang chờ duyệt của chính bạn." };
    }
    const reasonType =
      current.request_kind === "OUTING"
        ? parsed.data.reasonType
        : "NOT_APPLICABLE";
    if (!reasonType) {
      await client.query("ROLLBACK");
      return { error: "Vui lòng chọn mục đích ra ngoài." };
    }
    if (current.request_kind === "EARLY_DEPARTURE" && endTime !== "18:00") {
      await client.query('ROLLBACK');
      return { error: 'Giờ kết thúc làm của đơn về sớm phải là 18:00.' };
    }
    if (
      (current.request_kind !== "OUTING" || reasonType === "PERSONAL") &&
      hours > MAX_LIMITED_OUT_OFFICE_HOURS
    ) {
      await client.query("ROLLBACK");
      return {
        error:
          "Đơn việc riêng, đi muộn hoặc về sớm không được vượt quá 4 giờ làm việc. Giờ nghỉ trưa và ngoài ca không tính.",
      };
    }
    const overlap = await client.query(
      `SELECT 1 FROM out_office_requests WHERE employee_id = $1 AND id <> $2
         AND request_date = $3 AND status NOT IN ('REJECTED','CANCELLED')
         AND start_time < $4 AND end_time > $5 LIMIT 1`,
      [user.id, requestId, requestDate, endTime, startTime],
    );
    if (overlap.rowCount) {
      await client.query("ROLLBACK");
      return { error: "Khung giờ mới bị trùng với một đơn ra ngoài khác." };
    }
    await client.query(
      `UPDATE out_office_requests SET request_date = $1, start_time = $2, end_time = $3,
              estimated_hours = $4, reason_type = $5, reason = $6, updated_at = NOW() WHERE id = $7`,
      [requestDate, startTime, endTime, hours, reasonType, reason, requestId],
    );
    await refreshApplicantSignature(client, "OUT_OFFICE", requestId, user.id);
    await client.query(
      `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
       VALUES ('OUT_OFFICE', $1, $2, 'UPDATED', $3::jsonb, $4::jsonb)`,
      [
        requestId,
        user.id,
        JSON.stringify(current),
        JSON.stringify({
          request_date: requestDate,
          start_time: startTime,
          end_time: endTime,
          estimated_hours: hours,
          reason_type: reasonType,
          reason,
        }),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Update Out Office Request Error]", error);
    return { error: "Không thể cập nhật đơn ra ngoài lúc này." };
  } finally {
    client.release();
  }
  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office");
  revalidatePath("/");
  await notifyOutOfficeApprovers(requestId).catch((error) =>
    console.error("[Out Office Updated Request Push Error]", error),
  );
  await notifyTeamLeadsOfOutOffice(requestId, "UPDATED").catch((error) =>
    console.error("[Out Office Team Lead Notification Error]", error),
  );
  return { success: true };
}

export async function cancelPendingOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsedId = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsedId.success) return { error: "Mã đơn không hợp lệ." };
  const requestId = parsedId.data;
  // Lấy trước thông tin báo Trưởng nhóm vì hủy đơn chờ duyệt sẽ xoá hẳn đơn.
  const teamLeadInfo = await getOutOfficeTeamLeadInfo(requestId).catch(() => null);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [user.id]);
    const selected = await client.query(
      `SELECT id, employee_id, status, request_kind, request_date::text AS request_date,
              TO_CHAR(start_time, 'HH24:MI') AS start_time, TO_CHAR(end_time, 'HH24:MI') AS end_time,
              estimated_hours::float AS estimated_hours, reason_type, reason
         FROM out_office_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const current = selected.rows[0];
    if (
      !current ||
      current.employee_id !== user.id ||
      current.status !== "PENDING"
    ) {
      await client.query("ROLLBACK");
      return { error: "Chỉ có thể hủy đơn đang chờ duyệt của chính bạn." };
    }
    // Hủy = xóa hẳn đơn cùng dữ liệu liên quan; các bảng này không có khóa ngoại tới đơn.
    await client.query(
      "DELETE FROM request_change_history WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
      [requestId],
    );
    await client.query(
      "DELETE FROM approval_history WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
      [requestId],
    );
    await client.query(
      "DELETE FROM reminder_dispatches WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
      [requestId],
    );
    await client.query("DELETE FROM notifications WHERE url = $1", [
      `/out-office/${requestId}`,
    ]);
    await client.query(
      "DELETE FROM request_signatures WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
      [requestId],
    );
    await client.query("DELETE FROM out_office_requests WHERE id = $1", [
      requestId,
    ]);
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Cancel Out Office Request Error]", error);
    return { error: "Không thể hủy đơn ra ngoài lúc này." };
  } finally {
    client.release();
  }
  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office");
  revalidatePath("/");
  await notifyTeamLeadsOfOutOffice(teamLeadInfo, "CANCELLED_BY_EMPLOYEE").catch(
    (error) => console.error("[Out Office Team Lead Notification Error]", error),
  );
  return { success: true };
}

/** Kế toán huỷ đơn ra ngoài / đi muộn / về sớm đã hoàn tất (chuyển sang "Đã huỷ"). */
export async function cancelCompletedOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = cancelCompletedInputSchema.safeParse({
    requestId: formData.get("requestId"),
    cancelReason: formData.get("cancelReason"),
  });
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message || "Thông tin huỷ đơn không hợp lệ.",
    };
  const { requestId, cancelReason } = parsed.data;
  const result = await cancelCompletedRequest(
    user,
    "OUT_OFFICE",
    requestId,
    cancelReason,
  );
  if (result.error) return { error: result.error };
  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath(`/out-office/${requestId}/form`);
  revalidatePath("/");
  await notifyRequestCancelled("OUT_OFFICE", requestId, cancelReason).catch(
    (error) => console.error("[Out-office Cancelled Push Error]", error),
  );
  await notifyTeamLeadsOfOutOffice(requestId, "CANCELLED_BY_ACCOUNTANT").catch(
    (error) => console.error("[Out Office Team Lead Notification Error]", error),
  );
  return { success: true };
}

const convertEarlyDepartureSchema = z.object({
  requestId: z.string().uuid("Mã đơn không hợp lệ."),
  endTime: z.string().regex(/^\d{2}:\d{2}$/, "Giờ quay lại không hợp lệ (HH:MM)"),
  reasonType: z.enum(["WORK", "PERSONAL"], {
    error: "Vui lòng chọn mục đích ra ngoài.",
  }),
});

type EarlyDepartureRow = {
  employee_id: string;
  status: string;
  request_kind: string;
  actual_departure_at: Date | null;
  request_date: string;
  start_time: string;
  end_time: string;
  estimated_hours: number;
  reason_type: string;
  reason: string | null;
};

async function lockEarlyDeparture(
  client: PoolClient,
  requestId: string,
): Promise<EarlyDepartureRow | undefined> {
  const selected = await client.query<EarlyDepartureRow>(
    `SELECT employee_id, status, request_kind, actual_departure_at,
            request_date::text AS request_date,
            TO_CHAR(start_time, 'HH24:MI') AS start_time, TO_CHAR(end_time, 'HH24:MI') AS end_time,
            estimated_hours::float AS estimated_hours, reason_type, reason
       FROM out_office_requests WHERE id = $1 FOR UPDATE`,
    [requestId],
  );
  return selected.rows[0];
}

const EARLY_DEPARTURE_LOCKED_ERROR =
  "Chỉ đổi/hủy được đơn về sớm đã duyệt của chính bạn, khi Bảo vệ chưa xác nhận rời công ty.";

function revalidateOutOfficeRequest(requestId: string) {
  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office");
  revalidatePath("/approvals/out-office/departures");
  revalidatePath("/");
}

/** Người nộp hủy đơn về sớm đã duyệt (Bảo vệ chưa xác nhận): đơn chuyển sang "Đã hủy". */
export async function cancelApprovedEarlyDepartureAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = cancelCompletedInputSchema.safeParse({
    requestId: formData.get("requestId"),
    cancelReason: formData.get("cancelReason"),
  });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message || "Thông tin hủy đơn không hợp lệ." };
  const { requestId, cancelReason } = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const current = await lockEarlyDeparture(client, requestId);
    if (!current || !canChangeApprovedEarlyDeparture(user.id, current)) {
      await client.query("ROLLBACK");
      return { error: EARLY_DEPARTURE_LOCKED_ERROR };
    }
    await client.query(
      "UPDATE out_office_requests SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1",
      [requestId],
    );
    await client.query(
      `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
       VALUES ('OUT_OFFICE', $1, $2, 'CANCELLED', $3::jsonb, $4::jsonb)`,
      [
        requestId,
        user.id,
        JSON.stringify({ status: current.status }),
        JSON.stringify({ status: "CANCELLED", cancel_reason: cancelReason }),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Cancel Approved Early Departure Error]", error);
    return { error: "Không thể hủy đơn về sớm lúc này. Vui lòng thử lại sau." };
  } finally {
    client.release();
  }
  revalidateOutOfficeRequest(requestId);
  await notifyEarlyDepartureChanged(requestId, "CANCELLED").catch((error) =>
    console.error("[Early Departure Cancelled Notification Error]", error),
  );
  return { success: true };
}

/**
 * Người nộp đổi đơn về sớm đã duyệt thành đơn ra ngoài: giữ ngày, giờ ra, lý do;
 * nhập giờ quay lại + mục đích. Đơn quay về Chờ duyệt (bỏ dấu duyệt cũ) và đi lại
 * luồng ra ngoài từ đầu: duyệt → Bảo vệ xác nhận ra → ảnh Timemark / Kế toán xác nhận về.
 */
export async function convertEarlyDepartureToOutingAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = convertEarlyDepartureSchema.safeParse({
    requestId: formData.get("requestId"),
    endTime: formData.get("endTime"),
    reasonType: formData.get("reasonType") ?? undefined,
  });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message || "Thông tin đổi đơn không hợp lệ." };
  const { requestId, endTime, reasonType } = parsed.data;
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [user.id]);
    const current = await lockEarlyDeparture(client, requestId);
    if (!current || !canChangeApprovedEarlyDeparture(user.id, current)) {
      await client.query("ROLLBACK");
      return { error: EARLY_DEPARTURE_LOCKED_ERROR };
    }
    // Giờ quay lại phải trước giờ kết thúc ca, nếu không thì vẫn là về sớm.
    if (endTime <= current.start_time || endTime >= current.end_time) {
      await client.query("ROLLBACK");
      return {
        error: `Giờ quay lại phải sau ${current.start_time} và trước ${current.end_time}.`,
      };
    }
    let hours: number;
    try {
      hours = calculateEstimatedHours(current.start_time, endTime);
    } catch {
      await client.query("ROLLBACK");
      return { error: "Khoảng giờ không hợp lệ." };
    }
    if (reasonType === "PERSONAL" && hours > MAX_LIMITED_OUT_OFFICE_HOURS) {
      await client.query("ROLLBACK");
      return { error: "Đơn ra ngoài việc riêng không được vượt quá 4 giờ làm việc." };
    }
    await client.query(
      `UPDATE out_office_requests
          SET request_kind = 'OUTING', end_time = $1, estimated_hours = $2,
              reason_type = $3, status = 'PENDING', approver_id = NULL, updated_at = NOW()
        WHERE id = $4`,
      [endTime, hours, reasonType, requestId],
    );
    // Lần duyệt cũ là cho đơn về sớm: bỏ dấu duyệt trên giấy, người nộp ký lại theo nội dung mới.
    await client.query(
      `DELETE FROM request_signatures
        WHERE request_type = 'OUT_OFFICE' AND request_id = $1 AND signer_role <> 'APPLICANT'`,
      [requestId],
    );
    await refreshApplicantSignature(client, "OUT_OFFICE", requestId, user.id);
    await client.query(
      `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
       VALUES ('OUT_OFFICE', $1, $2, 'UPDATED', $3::jsonb, $4::jsonb)`,
      [
        requestId,
        user.id,
        JSON.stringify({
          request_kind: current.request_kind,
          status: current.status,
          end_time: current.end_time,
          estimated_hours: current.estimated_hours,
        }),
        JSON.stringify({
          request_kind: "OUTING",
          status: "PENDING",
          end_time: endTime,
          estimated_hours: hours,
          reason_type: reasonType,
        }),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Convert Early Departure Error]", error);
    return { error: "Không thể đổi đơn lúc này. Vui lòng thử lại sau." };
  } finally {
    client.release();
  }
  revalidateOutOfficeRequest(requestId);
  revalidatePath(`/out-office/${requestId}/form`);
  await Promise.all([
    notifyOutOfficeApprovers(requestId).catch((error) =>
      console.error("[Converted Out Office Approver Push Error]", error),
    ),
    notifyEarlyDepartureChanged(requestId, "CONVERTED_TO_OUTING").catch((error) =>
      console.error("[Early Departure Converted Notification Error]", error),
    ),
  ]);
  return { success: true };
}

/**
 * Trưởng nhóm hủy đơn ra ngoài / đi muộn / về sớm của thành viên team khi đơn chưa
 * hoàn tất (Chờ duyệt, Đã duyệt, Đã ghi nhận). Đơn chuyển "Đã hủy", không xoá.
 */
export async function cancelOutOfficeByTeamLeadAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = cancelCompletedInputSchema.safeParse({
    requestId: formData.get("requestId"),
    cancelReason: formData.get("cancelReason"),
  });
  if (!parsed.success)
    return { error: parsed.error.issues[0]?.message || "Thông tin hủy đơn không hợp lệ." };
  const { requestId, cancelReason } = parsed.data;
  const client = await pool.connect();
  let previousStatus = "";
  try {
    await client.query("BEGIN");
    const selected = await client.query<{ employee_id: string; status: string }>(
      "SELECT employee_id, status FROM out_office_requests WHERE id = $1 FOR UPDATE",
      [requestId],
    );
    const current = selected.rows[0];
    const applicant = current ? await getSafeUserById(current.employee_id) : null;
    if (!current || !applicant || !canTeamLeadCancelOutOffice(user, applicant, current.status)) {
      await client.query("ROLLBACK");
      return {
        error:
          "Chỉ Trưởng nhóm phụ trách mới hủy được đơn của thành viên, khi đơn chưa hoàn tất.",
      };
    }
    previousStatus = current.status;
    await client.query(
      "UPDATE out_office_requests SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1",
      [requestId],
    );
    await client.query(
      `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
       VALUES ('OUT_OFFICE', $1, $2, 'CANCELLED', $3::jsonb, $4::jsonb)`,
      [
        requestId,
        user.id,
        JSON.stringify({ status: current.status }),
        JSON.stringify({ status: "CANCELLED", cancel_reason: cancelReason }),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Team Lead Cancel Out Office Error]", error);
    return { error: "Không thể hủy đơn lúc này. Vui lòng thử lại sau." };
  } finally {
    client.release();
  }
  revalidateOutOfficeRequest(requestId);
  revalidatePath(`/out-office/${requestId}/form`);
  await notifyOutOfficeCancelledByTeamLead(
    requestId,
    user.id,
    cancelReason,
    previousStatus === "APPROVED",
  ).catch((error) => console.error("[Team Lead Cancel Notification Error]", error));
  return { success: true };
}
