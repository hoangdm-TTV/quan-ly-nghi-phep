"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PoolClient } from "pg";
import { pool } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { requireAuth } from "@/lib/auth/permissions";
import {
  canApproveWorkflowRequests,
  canSubmitPersonalRequests,
} from "@/lib/auth/roles";
import { canManageLeaveNoticeExceptions, hasRole } from "@/lib/auth/roles";
import {
  getSafeUserById,
  hasActiveManagerForDepartment,
} from "@/lib/db/queries/users";
import { formatIsoDateVN } from "@/lib/date-time";
import {
  cancelCompletedInputSchema,
  cancelCompletedRequest,
} from "@/lib/requests/cancel-completed";
import { calculateLeaveDurationWithHolidays } from "./calculator";
import { getLegacyLeaveDayPart } from "./day-part";
import {
  getMinimumLeaveStartDate,
  getVietnamDateOnly,
  isWithinLeaveNoticePeriod,
} from "./notice-period";
import { requiresDirectorApprovalForLeave } from "./monthly-approval";
import {
  evaluateLeaveApproval,
  evaluateLeaveRejection,
  LeaveStatus,
} from "./workflow";
import {
  notifyDirectorsOfNewLeave,
  notifyLeaveApprovers,
  notifyLeaveRequester,
  notifyRequestCancelled,
  getLeaveTeamLeadInfo,
  notifyTeamLeadsOfLeave,
} from "@/lib/notifications/push";
import {
  hasApplicantSignature,
  recordRequestSignature,
  refreshApplicantSignature,
  resolveSignerSignature,
  restoreRequestSignatures,
  takeRequestSignaturesForRevision,
  type SignatureSnapshot,
} from "@/lib/signatures/server";

/** Trạng thái đơn đã hoàn tất mà người nộp có thể gửi cập nhật để duyệt lại. */
const REVISABLE_LEAVE_STATUSES = ["COMPLETED", "WAITING_FOR_DOC"];

/** Bản đã duyệt được lưu lại khi đơn gửi cập nhật, để khôi phục nếu cần. */
type LeaveApprovedSnapshot = {
  status: LeaveStatus;
  approver_id: string | null;
  start_date: string;
  end_date: string;
  duration_days: number;
  day_part: string;
  start_day_part: string;
  end_day_part: string;
  requires_director_approval: boolean;
  contact_phone: string | null;
  reason: string;
  signatures: SignatureSnapshot[];
};

async function restoreApprovedLeaveSnapshot(
  client: PoolClient,
  requestId: string,
  snapshot: LeaveApprovedSnapshot,
): Promise<void> {
  await client.query(
    `UPDATE leave_requests
        SET status = $1, approver_id = $2, start_date = $3, end_date = $4,
            duration_days = $5, day_part = $6, start_day_part = $7, end_day_part = $8,
            requires_director_approval = $9, contact_phone = $10, reason = $11,
            rejection_reason = NULL, approved_snapshot = NULL, updated_at = NOW()
      WHERE id = $12`,
    [
      snapshot.status,
      snapshot.approver_id,
      snapshot.start_date,
      snapshot.end_date,
      snapshot.duration_days,
      snapshot.day_part,
      snapshot.start_day_part,
      snapshot.end_day_part,
      snapshot.requires_director_approval,
      snapshot.contact_phone,
      snapshot.reason,
      requestId,
    ],
  );
  await restoreRequestSignatures(client, "LEAVE", requestId, snapshot.signatures);
}

/** Phần thông tin đơn ghi vào lịch sử (không kèm chữ ký). */
function leaveSnapshotDetails(snapshot: LeaveApprovedSnapshot) {
  const { signatures: _signatures, ...details } = snapshot;
  return details;
}

const createLeaveSchema = z.object({
  startDate: z
    .string()
    .refine(isRealDate, "Ngày bắt đầu không hợp lệ (dd/mm/yyyy)"),
  endDate: z
    .string()
    .refine(isRealDate, "Ngày kết thúc không hợp lệ (dd/mm/yyyy)"),
  startDayPart: z.enum(["MORNING", "AFTERNOON"]).default("MORNING"),
  endDayPart: z.enum(["MORNING", "AFTERNOON"]).default("AFTERNOON"),
  replacementUserId: z.string().uuid().optional().or(z.literal("")),
  handoverNote: z
    .string()
    .trim()
    .max(2000, "Ghi chú bàn giao không được vượt quá 2000 ký tự.")
    .optional(),
  contactPhone: z
    .string()
    .trim()
    .min(9, "Số điện thoại liên hệ phải có ít nhất 9 chữ số.")
    .max(20, "Số điện thoại liên hệ quá dài.")
    .refine(
      (value) => {
        const digits = value.replace(/\D/g, "");
        return /^\+?[0-9][0-9\s().-]*$/.test(value) &&
          digits.length >= 9 &&
          digits.length <= 15;
      },
      "Số điện thoại liên hệ không hợp lệ.",
    ),
  reason: z
    .string()
    .trim()
    .min(5, "Lý do nghỉ phép phải có ít nhất 5 ký tự")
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
const editLeaveSchema = z.object({
  requestId: z.string().uuid("Mã đơn không hợp lệ."),
  startDate: z
    .string()
    .refine(isRealDate, "Ngày bắt đầu không hợp lệ (dd/mm/yyyy)"),
  endDate: z
    .string()
    .refine(isRealDate, "Ngày kết thúc không hợp lệ (dd/mm/yyyy)"),
  startDayPart: z.enum(["MORNING", "AFTERNOON"]).default("MORNING"),
  endDayPart: z.enum(["MORNING", "AFTERNOON"]).default("AFTERNOON"),
  contactPhone: z
    .string()
    .trim()
    .min(9, "Số điện thoại liên hệ phải có ít nhất 9 chữ số.")
    .max(20, "Số điện thoại liên hệ quá dài.")
    .refine(
      (value) => {
        const digits = value.replace(/\D/g, "");
        return /^\+?[0-9][0-9\s().-]*$/.test(value) &&
          digits.length >= 9 &&
          digits.length <= 15;
      },
      "Số điện thoại liên hệ không hợp lệ.",
    ),
  reason: z
    .string()
    .trim()
    .min(5, "Lý do nghỉ phép phải có ít nhất 5 ký tự")
    .max(1000, "Lý do quá dài"),
});

/** Đơn dài nhất cho phép (đủ cho nghỉ thai sản 6 tháng). */
const MAX_LEAVE_SPAN_DAYS = 366;

/**
 * Chặn khoảng ngày bất thường trước khi tính số ngày nghỉ (hàm tính lặp từng
 * ngày, nên khoảng 0001→9999 sẽ treo máy chủ). Chỉ nhận năm trước → năm sau.
 */
function leaveRangeError(startDate: string, endDate: string): string | null {
  const currentYear = Number(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
    }).format(new Date()),
  );
  const startYear = Number(startDate.slice(0, 4));
  const endYear = Number(endDate.slice(0, 4));
  if (
    startYear < currentYear - 1 ||
    endYear > currentYear + 1
  ) {
    return `Chỉ tạo đơn nghỉ trong khoảng năm ${currentYear - 1}–${currentYear + 1}.`;
  }
  const spanDays =
    (Date.parse(`${endDate}T00:00:00Z`) - Date.parse(`${startDate}T00:00:00Z`)) /
      86_400_000 +
    1;
  if (spanDays > MAX_LEAVE_SPAN_DAYS) {
    return `Một đơn nghỉ tối đa ${MAX_LEAVE_SPAN_DAYS} ngày.`;
  }
  return null;
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export type LeaveActionState = {
  success?: boolean;
  error?: string;
  /** Huỷ bản cập nhật: đơn được khôi phục (không bị xoá). */
  revisionCancelled?: boolean;
};

export type LeaveNoticeExceptionActionState = {
  success?: string;
  error?: string;
};

const PAST_EXCEPTION_GRACE_DAYS = 3;
const PAST_EXCEPTION_MAX_DAYS_BACK = 60;

function addDaysIso(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

const leaveNoticeExceptionSchema = z.object({
  employeeId: z.string().uuid("Nhân viên không hợp lệ."),
  leaveStartDate: z
    .string()
    .refine(isRealDate, "Ngày nghỉ không hợp lệ (dd/mm/yyyy)."),
  reason: z
    .string()
    .trim()
    .max(1000, "Lý do ngoại lệ không được vượt quá 1000 ký tự.")
    .transform((value) => value || null),
});

export async function grantLeaveNoticeExceptionAction(
  _prevState: LeaveNoticeExceptionActionState | null,
  formData: FormData,
): Promise<LeaveNoticeExceptionActionState> {
  const director = await requireAuth();
  if (!canManageLeaveNoticeExceptions(director)) {
    return { error: "Chỉ Giám đốc mới có quyền mở ngoại lệ báo trước." };
  }

  const parsed = leaveNoticeExceptionSchema.safeParse({
    employeeId: formData.get("employeeId"),
    leaveStartDate: formData.get("leaveStartDate"),
    reason: formData.get("reason") ?? "",
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Thông tin ngoại lệ không hợp lệ.",
    };
  }

  const { employeeId, leaveStartDate, reason } = parsed.data;
  const today = getVietnamDateOnly();
  if (leaveStartDate < addDaysIso(today, -PAST_EXCEPTION_MAX_DAYS_BACK)) {
    return {
      error: `Chỉ mở ngoại lệ cho ngày nghỉ trong vòng ${PAST_EXCEPTION_MAX_DAYS_BACK} ngày trở lại.`,
    };
  }
  // Ngày đã qua: cho nhân viên PAST_EXCEPTION_GRACE_DAYS ngày để nộp đơn bổ sung.
  const expiryDate =
    leaveStartDate < today
      ? addDaysIso(today, PAST_EXCEPTION_GRACE_DAYS)
      : leaveStartDate;
  if (!isWithinLeaveNoticePeriod(leaveStartDate)) {
    return {
      error: `Ngày nghỉ này đã đủ thời hạn báo trước. Chỉ mở ngoại lệ cho ngày trước ${formatIsoDateVN(getMinimumLeaveStartDate())}.`,
    };
  }

  try {
    const employee = await pool.query(
      `SELECT id
         FROM users
        WHERE id = $1
          AND id <> $2
          AND is_active = TRUE
          AND employment_status = 'ACTIVE'
          AND role NOT IN ('ADMIN', 'DIRECTOR')
          AND NOT (roles && ARRAY['ADMIN', 'DIRECTOR']::varchar[])`,
      [employeeId, director.id],
    );
    if (employee.rowCount === 0) {
      return { error: "Không tìm thấy nhân viên đang hoạt động để cấp ngoại lệ." };
    }

    const grant = await pool.query(
      `INSERT INTO leave_notice_exceptions
         (employee_id, leave_start_date, granted_by, reason, expires_at)
       VALUES (
         $1, $2, $3, $4,
         (($5::date + INTERVAL '1 day')::timestamp AT TIME ZONE 'Asia/Ho_Chi_Minh')
       )
       ON CONFLICT (employee_id, leave_start_date) WHERE used_at IS NULL
       DO NOTHING
       RETURNING id`,
      [employeeId, leaveStartDate, director.id, reason, expiryDate],
    );
    if (grant.rowCount === 0) {
      return {
        error: "Đã có ngoại lệ đang mở cho nhân viên này và ngày nghỉ đã chọn.",
      };
    }
  } catch (error) {
    console.error("[Leave Notice Exception Error]", error);
    return { error: "Không thể mở ngoại lệ lúc này. Vui lòng thử lại sau." };
  }

  revalidatePath("/approvals/leave/exceptions");
  revalidatePath("/leave/new");
  return { success: "Đã mở quyền nộp một đơn cho nhân viên và ngày nghỉ đã chọn." };
}

const MAX_LEAVE_IMAGE_SIZE = 5 * 1024 * 1024;
const MAX_LEAVE_PDF_SIZE = 5 * 1024 * 1024;

/** Chủ đơn nộp giấy đã ký sau khi được duyệt; tệp và trạng thái được lưu cùng một transaction. */
export async function uploadLeaveDocumentAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canSubmitPersonalRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền nộp giấy nghỉ phép." };
  }

  const parsedRequestId = z
    .string()
    .uuid()
    .safeParse(formData.get("requestId"));
  if (!parsedRequestId.success)
    return { error: "Mã đơn nghỉ phép không hợp lệ." };
  const requestId = parsedRequestId.data;

  const fileValue = formData.get("documentFile");
  if (!fileValue || typeof fileValue === "string") {
    return { error: "Vui lòng chọn ảnh hoặc PDF giấy nghỉ phép đã ký." };
  }
  const file = fileValue as File;
  if (!["application/pdf", "image/png", "image/jpeg"].includes(file.type)) {
    return { error: "Chỉ chấp nhận tệp PDF, PNG hoặc JPEG." };
  }
  const maxSize = file.type === "application/pdf" ? MAX_LEAVE_PDF_SIZE : MAX_LEAVE_IMAGE_SIZE;
  if (file.size <= 0 || file.size > maxSize) {
    return {
      error: file.type === "application/pdf"
        ? "Tệp PDF phải có dung lượng lớn hơn 0 và không vượt quá 5 MB."
        : "Ảnh phải có dung lượng lớn hơn 0 và không vượt quá 5 MB sau khi nén.",
    };
  }

  let documentBytes: Buffer;
  try {
    documentBytes = Buffer.from(await file.arrayBuffer());
  } catch {
    return { error: "Không thể đọc tệp đã chọn. Vui lòng thử lại." };
  }

  const isPdf =
    file.type === "application/pdf" &&
    documentBytes.subarray(0, 5).toString("ascii") === "%PDF-";
  const isPng =
    file.type === "image/png" &&
    documentBytes
      .subarray(0, 8)
      .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const isJpeg =
    file.type === "image/jpeg" &&
    documentBytes.length >= 3 &&
    documentBytes[0] === 0xff &&
    documentBytes[1] === 0xd8 &&
    documentBytes[2] === 0xff;
  if (!isPdf && !isPng && !isJpeg) {
    return {
      error: "Nội dung tệp không khớp với định dạng PDF, PNG hoặc JPEG.",
    };
  }

  const safeFileName =
    file.name
      .normalize("NFKC")
      .replace(/[\/\\\u0000-\u001f\u007f]/g, "_")
      .trim()
      .slice(0, 180) || "signed-leave-document";
  let client: PoolClient | undefined;
  try {
    client = await pool.connect();
    await client.query("BEGIN");
    const requestResult = await client.query(
      `SELECT employee_id, status, document_data IS NOT NULL AS has_document
         FROM leave_requests
        WHERE id = $1
        FOR UPDATE`,
      [requestId],
    );
    const leaveRequest = requestResult.rows[0];
    if (!leaveRequest) {
      await client.query("ROLLBACK");
      return { error: "Không tìm thấy đơn nghỉ phép." };
    }
    if (leaveRequest.employee_id !== currentUser.id) {
      await client.query("ROLLBACK");
      return { error: "Chỉ người tạo đơn mới được nộp giấy nghỉ phép." };
    }
    if (
      leaveRequest.status !== "WAITING_FOR_DOC" ||
      leaveRequest.has_document
    ) {
      await client.query("ROLLBACK");
      return {
        error:
          "Chỉ có thể nộp giấy một lần khi đơn đang ở trạng thái chờ nộp giấy.",
      };
    }

    const updateResult = await client.query<{ document_uploaded_at: Date }>(
      `UPDATE leave_requests
          SET document_data = $1,
              document_mime_type = $2,
              document_file_name = $3,
              document_uploaded_at = NOW(),
              document_url = $4,
              status = 'COMPLETED',
              updated_at = NOW()
        WHERE id = $5
          AND employee_id = $6
          AND status = 'WAITING_FOR_DOC'
          AND document_data IS NULL
        RETURNING document_uploaded_at`,
      [
        documentBytes,
        file.type,
        safeFileName,
        `/api/leave/${requestId}/document`,
        requestId,
        currentUser.id,
      ],
    );
    if (updateResult.rowCount !== 1) {
      await client.query("ROLLBACK");
      return {
        error:
          "Đơn đã được cập nhật ở nơi khác. Tải lại trang và kiểm tra trạng thái.",
      };
    }

    await client.query(
      `INSERT INTO request_change_history
        (request_type, request_id, actor_id, action, before_data, after_data)
       VALUES ('LEAVE', $1, $2, 'LEAVE_DOCUMENT_UPLOADED', $3::jsonb, $4::jsonb)`,
      [
        requestId,
        currentUser.id,
        JSON.stringify({ status: "WAITING_FOR_DOC" }),
        JSON.stringify({
          status: "COMPLETED",
          document_file_name: safeFileName,
          document_uploaded_at: updateResult.rows[0].document_uploaded_at,
        }),
      ],
    );

    await client.query("COMMIT");
  } catch (error) {
    if (client) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Kết nối có thể không vào được transaction hoặc đã bị đóng.
      }
    }
    console.error("[Upload Leave Document Error]", error);
    return {
      error: "Không thể lưu giấy nghỉ phép lúc này. Vui lòng thử lại sau.",
    };
  } finally {
    client?.release();
  }

  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath("/");
  redirect(`/leave/${requestId}`);
}

/**
 * Server Action: Tạo đơn nghỉ phép mới
 */
export async function createLeaveRequestAction(
  prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canSubmitPersonalRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền tạo đơn nghỉ phép." };
  }

  if (!currentUser.manager_id || currentUser.manager_id === currentUser.id) {
    return { error: "Bạn chưa được gán người duyệt hợp lệ. Vui lòng liên hệ quản trị nhân sự." };
  }

  // 2. Validate dữ liệu đầu vào
  const rawStartDate = formData.get("startDate");
  const rawEndDate = formData.get("endDate");
  const rawStartDayPart = formData.get("startDayPart") || "MORNING";
  const rawEndDayPart = formData.get("endDayPart") || "AFTERNOON";
  const rawReplacementUserId = formData.get("replacementUserId") || "";
  const rawHandoverNote = formData.get("handoverNote") || "";
  const rawContactPhone = formData.get("contactPhone");
  const rawReason = formData.get("reason");

  const validated = createLeaveSchema.safeParse({
    startDate: rawStartDate,
    endDate: rawEndDate,
    startDayPart: rawStartDayPart,
    endDayPart: rawEndDayPart,
    replacementUserId: rawReplacementUserId,
    handoverNote: rawHandoverNote,
    contactPhone: rawContactPhone,
    reason: rawReason,
  });

  if (!validated.success) {
    return {
      error: validated.error.issues[0]?.message || "Dữ liệu không hợp lệ.",
    };
  }

  const {
    startDate,
    endDate,
    startDayPart,
    endDayPart,
    replacementUserId,
    handoverNote,
    contactPhone,
    reason,
  } = validated.data;
  if (endDate < startDate)
    return { error: "Ngày kết thúc không được trước ngày bắt đầu." };
  const rangeError = leaveRangeError(startDate, endDate);
  if (rangeError) return { error: rangeError };

  if (
    startDate === endDate &&
    startDayPart === "AFTERNOON" &&
    endDayPart === "MORNING"
  ) {
    const isSunday =
      new Date(`${startDate}T00:00:00.000Z`).getUTCDay() === 0;
    if (!isSunday) {
      return { error: "Buổi kết thúc không thể trước buổi bắt đầu trong cùng ngày." };
    }
  }
  if (replacementUserId === currentUser.id) {
    return { error: "Người thay thế phải là một nhân viên khác." };
  }

  // 3. Tính số ngày nghỉ làm việc thực tế ở Server (trừ Chủ Nhật và ngày lễ)
  let durationDays: number;
  try {
    durationDays = await calculateLeaveDurationWithHolidays(
      startDate,
      endDate,
      startDayPart,
      endDayPart,
    );
  } catch {
    return { error: "Khoảng ngày không hợp lệ." };
  }

  const sundayOnlyRequest =
    durationDays === 0 &&
    startDate === endDate &&
    new Date(`${startDate}T00:00:00.000Z`).getUTCDay() === 0;
  if (durationDays <= 0 && !sundayOnlyRequest) {
    return {
      error:
        "Khoảng thời gian bạn chọn không có ngày làm việc hợp lệ hoặc buổi kết thúc trước buổi bắt đầu.",
    };
  }
  const dayPart = getLegacyLeaveDayPart(
    startDate,
    endDate,
    startDayPart,
    endDayPart,
  );
  const effectiveDuration = durationDays;

  const signing = await resolveSignerSignature(
    currentUser.id,
    formData.get("signatureData"),
  );
  if (!signing.signature) return { error: signing.error };

  // 4. Kiểm tra trùng + ghi đơn trong cùng transaction để chống race condition
  const client = await pool.connect();
  let requestId: string | undefined;
  let noticeExceptionId: string | undefined;
  try {
    await client.query("BEGIN");
    // Serialize submissions by employee so concurrent requests cannot both pass the overlap check.
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
      currentUser.id,
    ]);
    if (isWithinLeaveNoticePeriod(startDate)) {
      const noticeException = await client.query<{ id: string }>(
        `SELECT id
           FROM leave_notice_exceptions
          WHERE employee_id = $1
            AND leave_start_date = $2
            AND used_at IS NULL
            AND expires_at > NOW()
          FOR UPDATE`,
        [currentUser.id, startDate],
      );
      if (!noticeException.rows[0]) {
        await client.query("ROLLBACK");
        return {
          error:
            "Đơn nghỉ phép cần được gửi trước ít nhất 3 ngày. Hãy liên hệ Giám đốc để xin mở ngoại lệ cho ngày nghỉ này.",
        };
      }
      noticeExceptionId = noticeException.rows[0].id;
    }

    const overlapCheck = await client.query(
      `SELECT id FROM leave_requests
       WHERE employee_id = $1
         AND status NOT IN ('REJECTED', 'CANCELLED')
         AND start_date <= $2
         AND end_date >= $3
       LIMIT 1`,
      [currentUser.id, endDate, startDate],
    );

    if (overlapCheck.rows.length > 0) {
      await client.query("ROLLBACK");
      return {
        error:
          "Bạn đã có một đơn nghỉ phép khác đang chờ xử lý hoặc đã duyệt trong khoảng thời gian này.",
      };
    }

    const requiresDirectorApproval = await requiresDirectorApprovalForLeave(
      client,
      {
        employeeId: currentUser.id,
        startDate,
        endDate,
        startDayPart,
        endDayPart,
        durationDays: effectiveDuration,
      },
    );

    const leaveYear = Number(startDate.slice(0, 4));
    const balanceResult = await client.query<{
      entitled_days: number;
      used_days: number;
      pending_days: number;
    }>(
      `SELECT e.entitled_days::float AS entitled_days,
              COALESCE(SUM(lr.duration_days) FILTER (WHERE lr.status IN ('WAITING_FOR_DOC', 'COMPLETED')), 0)::float AS used_days,
              COALESCE(SUM(lr.duration_days) FILTER (WHERE lr.status IN ('PENDING', 'APPROVED_BY_LEAD')), 0)::float AS pending_days
         FROM leave_entitlements e
         LEFT JOIN leave_requests lr ON lr.employee_id = e.user_id AND EXTRACT(YEAR FROM lr.start_date) = e.leave_year
        WHERE e.user_id = $1 AND e.leave_year = $2
        GROUP BY e.entitled_days`,
      [currentUser.id, leaveYear],
    );
    const balance = balanceResult.rows[0];
    if (
      balance &&
      Number(balance.used_days) +
        Number(balance.pending_days) +
        effectiveDuration >
        Number(balance.entitled_days)
    ) {
      const remaining = Math.max(
        0,
        Number(balance.entitled_days) -
          Number(balance.used_days) -
          Number(balance.pending_days),
      );
      await client.query("ROLLBACK");
      return {
        error: `Số ngày còn khả dụng trong năm ${leaveYear} là ${remaining}. Đơn này cần ${effectiveDuration} ngày.`,
      };
    }

    const insertResult = await client.query<{ id: string }>(
      `INSERT INTO leave_requests
        (employee_id, start_date, end_date, duration_days, day_part, start_day_part, end_day_part, requires_director_approval, replacement_user_id, handover_note, contact_phone, reason, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, NULLIF($9, '')::uuid, NULLIF($10, ''), $11, $12, 'PENDING') RETURNING id`,
      [
        currentUser.id,
        startDate,
        endDate,
        effectiveDuration,
        dayPart,
        startDayPart,
        endDayPart,
        requiresDirectorApproval,
        replacementUserId || "",
        handoverNote?.trim() || "",
        contactPhone,
        reason.trim(),
      ],
    );
    requestId = insertResult.rows[0]?.id;
    if (noticeExceptionId && requestId) {
      await client.query(
        `UPDATE leave_notice_exceptions
            SET used_at = NOW(), used_request_id = $1
          WHERE id = $2 AND used_at IS NULL`,
        [requestId, noticeExceptionId],
      );
    }
    await client.query(
      `INSERT INTO request_change_history
        (request_type, request_id, actor_id, action, after_data)
       VALUES ('LEAVE', $1, $2, 'CREATED', $3::jsonb)`,
      [
        requestId,
        currentUser.id,
        JSON.stringify({
          start_date: startDate,
          end_date: endDate,
          duration_days: effectiveDuration,
          day_part: dayPart,
          start_day_part: startDayPart,
          end_day_part: endDayPart,
          requires_director_approval: requiresDirectorApproval,
          replacement_user_id: replacementUserId || null,
          handover_note: handoverNote?.trim() || null,
          contact_phone: contactPhone,
          reason: reason.trim(),
          status: "PENDING",
        }),
      ],
    );
    await recordRequestSignature(client, {
      requestType: "LEAVE",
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
    console.error("[Create Leave Error]", error);
    return {
      error: "Không thể tạo đơn nghỉ phép lúc này. Vui lòng thử lại sau.",
    };
  } finally {
    client.release();
  }

  if (requestId) {
    await notifyLeaveApprovers(requestId).catch((error) => {
      console.error("[Leave Push Notification Error]", error);
    });
    await notifyDirectorsOfNewLeave(requestId).catch((error) => {
      console.error("[Leave Director Notification Error]", error);
    });
    await notifyTeamLeadsOfLeave(requestId, "CREATED").catch((error) => {
      console.error("[Leave Team Lead Notification Error]", error);
    });
  }
  revalidatePath("/leave");
  redirect("/leave");
}

/**
 * Server Action: Phê duyệt đơn nghỉ phép
 */
export async function approveLeaveRequestAction(
  prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canApproveWorkflowRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền duyệt đơn nghỉ phép." };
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

  let nextStatus: LeaveStatus | undefined;

  try {
    const failure = await withTransaction(async (client): Promise<LeaveActionState | null> => {
      // 1. Khóa hàng FOR UPDATE để chống thao tác đồng thời (race condition)
      const selectRes = await client.query(
        `SELECT id, employee_id, status, requires_director_approval
         FROM leave_requests 
         WHERE id = $1 
         FOR UPDATE`,
        [requestId],
      );

      if (selectRes.rows.length === 0) {
        return { error: "Không tìm thấy đơn nghỉ phép." };
      }

      const leaveRequest = selectRes.rows[0];
      const applicant = await getSafeUserById(leaveRequest.employee_id, client);

      if (!applicant) {
        return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
      }

      const directorDirectApproval =
        hasRole(currentUser, "DIRECTOR") &&
        leaveRequest.status === "PENDING" &&
        !(await hasActiveManagerForDepartment(applicant.department_id, client));

      // 2. Kiểm tra thẩm quyền phê duyệt
      const evaluation = evaluateLeaveApproval(
        currentUser,
        applicant,
        leaveRequest.status as LeaveStatus,
        leaveRequest.requires_director_approval,
        directorDirectApproval,
      );

      if (!evaluation.allowed || !evaluation.nextStatus || !evaluation.action) {
        return {
          error:
            evaluation.reason || "Bạn không có thẩm quyền phê duyệt đơn này.",
        };
      }
      nextStatus = evaluation.nextStatus;
      // Đơn đã ký online hoàn tất ngay khi duyệt xong; đơn cũ (chưa có chữ ký
      // người làm đơn) vẫn chờ nộp giấy như trước.
      if (
        nextStatus === "WAITING_FOR_DOC" &&
        (await hasApplicantSignature(client, "LEAVE", requestId))
      ) {
        nextStatus = "COMPLETED";
      }

      // 3. Cập nhật trạng thái đơn nghỉ phép
      await client.query(
        `UPDATE leave_requests
         SET status = $1, approver_id = $2, updated_at = NOW(),
             -- Duyệt xong bản cập nhật thì bỏ bản đã duyệt cũ đang lưu.
             approved_snapshot = CASE
               WHEN $1::varchar IN ('COMPLETED', 'WAITING_FOR_DOC') THEN NULL
               ELSE approved_snapshot
             END
         WHERE id = $3`,
        [nextStatus, currentUser.id, requestId],
      );
      await recordRequestSignature(client, {
        requestType: "LEAVE",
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

      // 4. Ghi nhận vào lịch sử phê duyệt
      await client.query(
        `INSERT INTO approval_history (request_type, request_id, approver_id, action, comment) 
         VALUES ('LEAVE', $1, $2, $3, $4)`,
        [requestId, currentUser.id, evaluation.action, comment],
      );
      return null;
    });
    if (failure) return failure;
  } catch (error) {
    console.error("[Approve Leave Error]", error);
    return {
      error:
        "Có lỗi xảy ra trong quá trình xử lý phê duyệt. Vui lòng thử lại sau.",
    };
  }

  if (nextStatus === "APPROVED_BY_LEAD") {
    await notifyLeaveApprovers(requestId).catch((error) => {
      console.error("[Leave Push Notification Error]", error);
    });
  }
  await notifyLeaveRequester(
    requestId,
    nextStatus === "APPROVED_BY_LEAD" || nextStatus === "COMPLETED"
      ? nextStatus
      : "WAITING_FOR_DOC",
  ).catch((error) => console.error("[Leave Requester Push Error]", error));
  revalidatePath("/approvals/leave");
  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  return { success: true };
}

/**
 * Server Action: Từ chối đơn nghỉ phép
 */
export async function rejectLeaveRequestAction(
  prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canApproveWorkflowRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền từ chối đơn nghỉ phép." };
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

  let revisionRejected = false;

  try {
    const failure = await withTransaction(async (client): Promise<LeaveActionState | null> => {
      // 1. Khóa hàng FOR UPDATE
      const selectRes = await client.query(
        `SELECT id, employee_id, status, requires_director_approval, approved_snapshot,
                start_date::text AS start_date, end_date::text AS end_date,
                duration_days::float AS duration_days, day_part, start_day_part,
                end_day_part, contact_phone, reason
         FROM leave_requests
         WHERE id = $1
         FOR UPDATE`,
        [requestId],
      );

      if (selectRes.rows.length === 0) {
        return { error: "Không tìm thấy đơn nghỉ phép." };
      }

      const leaveRequest = selectRes.rows[0];
      const applicant = await getSafeUserById(leaveRequest.employee_id, client);

      if (!applicant) {
        return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
      }

      const directorDirectApproval =
        hasRole(currentUser, "DIRECTOR") &&
        leaveRequest.status === "PENDING" &&
        !(await hasActiveManagerForDepartment(applicant.department_id, client));

      // 2. Kiểm tra thẩm quyền từ chối
      const evaluation = evaluateLeaveRejection(
        currentUser,
        applicant,
        leaveRequest.status as LeaveStatus,
        leaveRequest.requires_director_approval,
        directorDirectApproval,
      );

      if (!evaluation.allowed) {
        return {
          error: evaluation.reason || "Bạn không có thẩm quyền từ chối đơn này.",
        };
      }

      const snapshot = leaveRequest.approved_snapshot as LeaveApprovedSnapshot | null;
      if (snapshot) {
        // 3a. Từ chối bản cập nhật: giữ nguyên đơn như bản đã duyệt trước đó.
        revisionRejected = true;
        await restoreApprovedLeaveSnapshot(client, requestId, snapshot);
        await client.query(
          `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
           VALUES ('LEAVE', $1, $2, 'REVISION_REJECTED', $3::jsonb, $4::jsonb)`,
          [
            requestId,
            currentUser.id,
            JSON.stringify({
              start_date: leaveRequest.start_date,
              end_date: leaveRequest.end_date,
              duration_days: leaveRequest.duration_days,
              day_part: leaveRequest.day_part,
              start_day_part: leaveRequest.start_day_part,
              end_day_part: leaveRequest.end_day_part,
              contact_phone: leaveRequest.contact_phone,
              reason: leaveRequest.reason,
            }),
            JSON.stringify(leaveSnapshotDetails(snapshot)),
          ],
        );
      } else {
        // 3. Cập nhật trạng thái thành REJECTED
        await client.query(
          `UPDATE leave_requests
           SET status = 'REJECTED', approver_id = $1, rejection_reason = $2, updated_at = NOW()
           WHERE id = $3`,
          [currentUser.id, rejectionReason, requestId],
        );
      }

      // 4. Ghi nhận vào lịch sử phê duyệt
      await client.query(
        `INSERT INTO approval_history (request_type, request_id, approver_id, action, comment) 
         VALUES ('LEAVE', $1, $2, 'REJECTED', $3)`,
        [requestId, currentUser.id, rejectionReason],
      );
      return null;
    });
    if (failure) return failure;
  } catch (error) {
    console.error("[Reject Leave Error]", error);
    return {
      error: "Có lỗi xảy ra trong quá trình từ chối đơn. Vui lòng thử lại sau.",
    };
  }

  revalidatePath("/approvals/leave");
  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  await notifyLeaveRequester(
    requestId,
    revisionRejected ? "REVISION_REJECTED" : "REJECTED",
  ).catch((error) =>
    console.error("[Leave Requester Push Error]", error),
  );
  return { success: true };
}

export async function updatePendingLeaveRequestAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const user = await requireAuth();
  const parsed = editLeaveSchema.safeParse({
    requestId: formData.get("requestId"),
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    startDayPart: formData.get("startDayPart") || "MORNING",
    endDayPart: formData.get("endDayPart") || "AFTERNOON",
    contactPhone: formData.get("contactPhone"),
    reason: formData.get("reason"),
  });
  if (!parsed.success)
    return {
      error: parsed.error.issues[0]?.message || "Thông tin đơn không hợp lệ.",
    };
  const {
    requestId,
    startDate,
    endDate,
    startDayPart,
    endDayPart,
    contactPhone,
    reason,
  } = parsed.data;
  if (endDate < startDate)
    return { error: "Ngày kết thúc không được trước ngày bắt đầu." };
  const rangeError = leaveRangeError(startDate, endDate);
  if (rangeError) return { error: rangeError };
  if (
    startDate === endDate &&
    startDayPart === "AFTERNOON" &&
    endDayPart === "MORNING"
  )
  {
    const isSunday =
      new Date(`${startDate}T00:00:00.000Z`).getUTCDay() === 0;
    if (!isSunday)
      return { error: "Buổi kết thúc không thể trước buổi bắt đầu trong cùng ngày." };
  }
  let durationDays: number;
  try {
    durationDays = await calculateLeaveDurationWithHolidays(
      startDate,
      endDate,
      startDayPart,
      endDayPart,
    );
  } catch {
    return { error: "Khoảng ngày không hợp lệ." };
  }
  const sundayOnlyRequest =
    durationDays === 0 &&
    startDate === endDate &&
    new Date(`${startDate}T00:00:00.000Z`).getUTCDay() === 0;
  if (durationDays <= 0 && !sundayOnlyRequest)
    return { error: "Khoảng ngày không có ngày làm việc." };
  const dayPart = getLegacyLeaveDayPart(
    startDate,
    endDate,
    startDayPart,
    endDayPart,
  );

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [user.id]);
    const currentResult = await client.query(
      `SELECT id, employee_id, status, start_date::text AS start_date, end_date::text AS end_date,
              duration_days::float AS duration_days, day_part, start_day_part, end_day_part,
              contact_phone, reason, approver_id, requires_director_approval
         FROM leave_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const current = currentResult.rows[0];
    const isRevision =
      Boolean(current) && REVISABLE_LEAVE_STATUSES.includes(current.status);
    if (
      !current ||
      current.employee_id !== user.id ||
      (current.status !== "PENDING" && !isRevision)
    ) {
      await client.query("ROLLBACK");
      return {
        error:
          "Chỉ có thể sửa đơn đang chờ duyệt hoặc cập nhật đơn đã hoàn tất của chính bạn.",
      };
    }
    if (
      isRevision &&
      current.start_date === startDate &&
      current.end_date === endDate &&
      current.start_day_part === startDayPart &&
      current.end_day_part === endDayPart &&
      (current.contact_phone || "") === (contactPhone || "") &&
      (current.reason || "").trim() === reason.trim()
    ) {
      await client.query("ROLLBACK");
      return { error: "Bạn chưa thay đổi nội dung nào của đơn." };
    }
    let noticeExceptionId: string | undefined;
    if (
      startDate !== current.start_date &&
      isWithinLeaveNoticePeriod(startDate)
    ) {
      const noticeException = await client.query<{ id: string }>(
        `SELECT id
           FROM leave_notice_exceptions
          WHERE employee_id = $1
            AND leave_start_date = $2
            AND used_at IS NULL
            AND expires_at > NOW()
          FOR UPDATE`,
        [user.id, startDate],
      );
      if (!noticeException.rows[0]) {
        await client.query("ROLLBACK");
        return {
          error:
            "Ngày bắt đầu mới phải được báo trước ít nhất 3 ngày. Hãy liên hệ Giám đốc để xin mở ngoại lệ cho ngày nghỉ này.",
        };
      }
      noticeExceptionId = noticeException.rows[0].id;
    }
    const overlap = await client.query(
      `SELECT 1 FROM leave_requests
        WHERE employee_id = $1 AND id <> $2 AND status NOT IN ('REJECTED', 'CANCELLED')
          AND start_date <= $3 AND end_date >= $4 LIMIT 1`,
      [user.id, requestId, endDate, startDate],
    );
    if (overlap.rowCount) {
      await client.query("ROLLBACK");
      return { error: "Khoảng ngày mới bị trùng với một đơn khác." };
    }
    const requiresDirectorApproval = await requiresDirectorApprovalForLeave(
      client,
      {
        employeeId: user.id,
        startDate,
        endDate,
        startDayPart,
        endDayPart,
        durationDays,
        excludeRequestId: requestId,
      },
    );
    const year = Number(startDate.slice(0, 4));
    const balance = await client.query<{
      entitled_days: number;
      committed_days: number;
    }>(
      `SELECT e.entitled_days::float AS entitled_days,
              COALESCE(SUM(lr.duration_days) FILTER (WHERE lr.status IN ('WAITING_FOR_DOC','COMPLETED','PENDING','APPROVED_BY_LEAD')), 0)::float AS committed_days
         FROM leave_entitlements e
         LEFT JOIN leave_requests lr ON lr.employee_id = e.user_id AND EXTRACT(YEAR FROM lr.start_date) = e.leave_year AND lr.id <> $3
        WHERE e.user_id = $1 AND e.leave_year = $2 GROUP BY e.entitled_days`,
      [user.id, year, requestId],
    );
    const quota = balance.rows[0];
    if (
      quota &&
      Number(quota.committed_days) + durationDays > Number(quota.entitled_days)
    ) {
      await client.query("ROLLBACK");
      return {
        error: `Hạn mức nghỉ phép năm ${year} không đủ cho khoảng ngày mới.`,
      };
    }
    if (isRevision) {
      // Lưu bản đã duyệt (kèm chữ ký) rồi đưa đơn về chờ duyệt lại từ đầu.
      const signatures = await takeRequestSignaturesForRevision(
        client,
        "LEAVE",
        requestId,
      );
      const snapshot: LeaveApprovedSnapshot = {
        status: current.status,
        approver_id: current.approver_id,
        start_date: current.start_date,
        end_date: current.end_date,
        duration_days: current.duration_days,
        day_part: current.day_part,
        start_day_part: current.start_day_part,
        end_day_part: current.end_day_part,
        requires_director_approval: current.requires_director_approval,
        contact_phone: current.contact_phone,
        reason: current.reason,
        signatures,
      };
      await client.query(
        `UPDATE leave_requests
            SET status = 'PENDING', approver_id = NULL, rejection_reason = NULL,
                approved_snapshot = $2::jsonb
          WHERE id = $1`,
        [requestId, JSON.stringify(snapshot)],
      );
    }
    await client.query(
      `UPDATE leave_requests
          SET start_date = $1, end_date = $2, duration_days = $3, day_part = $4,
              start_day_part = $5, end_day_part = $6, requires_director_approval = $7,
              contact_phone = $8, reason = $9, updated_at = NOW()
        WHERE id = $10`,
      [
        startDate,
        endDate,
        durationDays,
        dayPart,
        startDayPart,
        endDayPart,
        requiresDirectorApproval,
        contactPhone,
        reason,
        requestId,
      ],
    );
    if (noticeExceptionId) {
      await client.query(
        `UPDATE leave_notice_exceptions
            SET used_at = NOW(), used_request_id = $1
          WHERE id = $2 AND used_at IS NULL`,
        [requestId, noticeExceptionId],
      );
    }
    await refreshApplicantSignature(client, "LEAVE", requestId, user.id);
    await client.query(
      `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
       VALUES ('LEAVE', $1, $2, $3, $4::jsonb, $5::jsonb)`,
      [
        requestId,
        user.id,
        isRevision ? "REVISED" : "UPDATED",
        JSON.stringify(current),
        JSON.stringify({
          start_date: startDate,
          end_date: endDate,
          duration_days: durationDays,
          day_part: dayPart,
          start_day_part: startDayPart,
          end_day_part: endDayPart,
          requires_director_approval: requiresDirectorApproval,
          contact_phone: contactPhone,
          reason,
        }),
      ],
    );
    await client.query("COMMIT");
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Update Leave Request Error]", error);
    return { error: "Không thể cập nhật đơn nghỉ phép lúc này." };
  } finally {
    client.release();
  }
  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  revalidatePath("/approvals/leave");
  revalidatePath("/");
  await notifyLeaveApprovers(requestId).catch((error) =>
    console.error("[Leave Updated Request Push Error]", error),
  );
  await notifyTeamLeadsOfLeave(requestId, "UPDATED").catch((error) =>
    console.error("[Leave Team Lead Notification Error]", error),
  );
  return { success: true };
}

export async function cancelPendingLeaveRequestAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const user = await requireAuth();
  const parsedId = z.string().uuid().safeParse(formData.get("requestId"));
  if (!parsedId.success) return { error: "Mã đơn không hợp lệ." };
  const requestId = parsedId.data;
  // Lấy trước thông tin báo Trưởng nhóm vì hủy đơn chờ duyệt sẽ xoá hẳn đơn.
  const teamLeadInfo = await getLeaveTeamLeadInfo(requestId).catch(() => null);
  const client = await pool.connect();
  let revisionCancelled = false;
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [user.id]);
    const selected = await client.query(
      `SELECT id, employee_id, status, start_date::text AS start_date, end_date::text AS end_date,
              duration_days::float AS duration_days, day_part, start_day_part,
              end_day_part, contact_phone, reason, approved_snapshot
         FROM leave_requests WHERE id = $1 FOR UPDATE`,
      [requestId],
    );
    const current = selected.rows[0];
    if (!current || current.employee_id !== user.id) {
      await client.query("ROLLBACK");
      return { error: "Chỉ có thể hủy đơn đang chờ duyệt của chính bạn." };
    }
    const snapshot = current.approved_snapshot as LeaveApprovedSnapshot | null;
    if (
      snapshot &&
      (current.status === "PENDING" || current.status === "APPROVED_BY_LEAD")
    ) {
      // Huỷ bản cập nhật: khôi phục đơn đã duyệt, không xoá đơn.
      revisionCancelled = true;
      await restoreApprovedLeaveSnapshot(client, requestId, snapshot);
      const {
        approved_snapshot: _snapshot,
        employee_id: _employeeId,
        id: _id,
        ...revised
      } = current;
      await client.query(
        `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
         VALUES ('LEAVE', $1, $2, 'REVISION_CANCELLED', $3::jsonb, $4::jsonb)`,
        [
          requestId,
          user.id,
          JSON.stringify(revised),
          JSON.stringify(leaveSnapshotDetails(snapshot)),
        ],
      );
      await client.query("COMMIT");
    } else if (current.status !== "PENDING") {
      await client.query("ROLLBACK");
      return { error: "Chỉ có thể hủy đơn đang chờ duyệt của chính bạn." };
    } else {
      // Hủy = xóa hẳn đơn cùng dữ liệu liên quan; các bảng này không có khóa ngoại tới đơn.
      await client.query(
        "DELETE FROM request_change_history WHERE request_type = 'LEAVE' AND request_id = $1",
        [requestId],
      );
      await client.query(
        "DELETE FROM approval_history WHERE request_type = 'LEAVE' AND request_id = $1",
        [requestId],
      );
      await client.query(
        "DELETE FROM reminder_dispatches WHERE request_type = 'LEAVE' AND request_id = $1",
        [requestId],
      );
      await client.query("DELETE FROM notifications WHERE url = $1", [
        `/leave/${requestId}`,
      ]);
      await client.query(
        "DELETE FROM request_signatures WHERE request_type = 'LEAVE' AND request_id = $1",
        [requestId],
      );
      await client.query("DELETE FROM leave_requests WHERE id = $1", [requestId]);
      await client.query("COMMIT");
    }
  } catch (error) {
    try {
      await client.query("ROLLBACK");
    } catch {}
    console.error("[Cancel Leave Request Error]", error);
    return { error: "Không thể hủy đơn nghỉ phép lúc này." };
  } finally {
    client.release();
  }
  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  revalidatePath("/approvals/leave");
  revalidatePath("/");
  // Hủy bản cập nhật: đọc lại đơn đã khôi phục; hủy hẳn: dùng thông tin lấy trước.
  await notifyTeamLeadsOfLeave(
    revisionCancelled ? requestId : teamLeadInfo,
    revisionCancelled ? "REVISION_CANCELLED" : "CANCELLED_BY_EMPLOYEE",
  ).catch((error) => console.error("[Leave Team Lead Notification Error]", error));
  return { success: true, revisionCancelled };
}

/** Kế toán huỷ đơn nghỉ phép đã hoàn tất (chuyển sang "Đã huỷ", không xoá). */
export async function cancelCompletedLeaveRequestAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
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
  const result = await cancelCompletedRequest(user, "LEAVE", requestId, cancelReason);
  if (result.error) return { error: result.error };
  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  revalidatePath("/");
  await notifyRequestCancelled("LEAVE", requestId, cancelReason).catch((error) =>
    console.error("[Leave Cancelled Push Error]", error),
  );
  await notifyTeamLeadsOfLeave(requestId, "CANCELLED_BY_ACCOUNTANT").catch(
    (error) => console.error("[Leave Team Lead Notification Error]", error),
  );
  return { success: true };
}
