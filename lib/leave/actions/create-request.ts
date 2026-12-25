"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { canSubmitPersonalRequests } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyDirectorsOfNewLeave,
  notifyLeaveApprovers,
  notifyTeamLeadsOfLeave,
  settleNotifications,
} from "@/lib/notifications/push";
import {
  recordRequestSignature,
  resolveSignerSignature,
} from "@/lib/signatures/server";
import type { LeaveActionState } from "../action-state";
import { calculateLeaveDurationWithHolidays } from "../calculator";
import { getLegacyLeaveDayPart } from "../day-part";
import { requiresDirectorApprovalForLeave } from "../monthly-approval";
import { isWithinLeaveNoticePeriod } from "../notice-period";
import {
  getInsufficientBalance,
  getLeavePeriodError,
  getLeaveYear,
  hasOverlappingLeave,
  isLeaveDurationAllowed,
} from "../request-rules";
import { createLeaveSchema, type CreateLeaveInput } from "../request-schemas";
import {
  getActiveLeavePeriods,
  getLeaveBalance,
  lockEmployeeLeave,
  lockNoticeException,
  markNoticeExceptionUsed,
  recordLeaveChange,
} from "../request-store";
import { LEAVE_STATUS } from "../workflow";

/** Kiểm tra các điều kiện cần đọc DB; phải gọi khi đang giữ khoá của nhân viên. */
async function checkNewLeave(
  client: PoolClient,
  employeeId: string,
  input: CreateLeaveInput,
  durationDays: number,
): Promise<{ error: string } | { noticeExceptionId?: string }> {
  let noticeExceptionId: string | undefined;
  if (isWithinLeaveNoticePeriod(input.startDate)) {
    noticeExceptionId = await lockNoticeException(client, employeeId, input.startDate);
    if (!noticeExceptionId) {
      return {
        error:
          "Đơn nghỉ phép cần được gửi trước ít nhất 3 ngày. Hãy liên hệ Giám đốc để xin mở ngoại lệ cho ngày nghỉ này.",
      };
    }
  }

  if (hasOverlappingLeave(await getActiveLeavePeriods(client, employeeId), input)) {
    return {
      error:
        "Bạn đã có một đơn nghỉ phép khác đang chờ xử lý hoặc đã duyệt trong khoảng thời gian này.",
    };
  }

  const leaveYear = getLeaveYear(input.startDate);
  const shortage = getInsufficientBalance(
    await getLeaveBalance(client, employeeId, leaveYear),
    durationDays,
  );
  if (shortage) {
    return {
      error: `Số ngày còn khả dụng trong năm ${leaveYear} là ${shortage.remainingDays}. Đơn này cần ${durationDays} ngày.`,
    };
  }
  return { noticeExceptionId };
}

/** Ghi đơn mới kèm lịch sử; trả về mã đơn. */
async function insertLeave(
  client: PoolClient,
  employeeId: string,
  input: CreateLeaveInput,
  durationDays: number,
): Promise<string> {
  const requiresDirectorApproval = await requiresDirectorApprovalForLeave(client, {
    employeeId,
    startDate: input.startDate,
    endDate: input.endDate,
    startDayPart: input.startDayPart,
    endDayPart: input.endDayPart,
    durationDays,
  });
  const values = {
    start_date: input.startDate,
    end_date: input.endDate,
    duration_days: durationDays,
    day_part: getLegacyLeaveDayPart(
      input.startDate,
      input.endDate,
      input.startDayPart,
      input.endDayPart,
    ),
    start_day_part: input.startDayPart,
    end_day_part: input.endDayPart,
    requires_director_approval: requiresDirectorApproval,
    replacement_user_id: input.replacementUserId || null,
    handover_note: input.handoverNote || null,
    contact_phone: input.contactPhone,
    reason: input.reason,
    status: LEAVE_STATUS.PENDING,
  };
  const inserted = await client.query<{ id: string }>(
    `INSERT INTO leave_requests
       (employee_id, start_date, end_date, duration_days, day_part, start_day_part, end_day_part,
        requires_director_approval, replacement_user_id, handover_note, contact_phone, reason, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
     RETURNING id`,
    [
      employeeId,
      values.start_date,
      values.end_date,
      values.duration_days,
      values.day_part,
      values.start_day_part,
      values.end_day_part,
      values.requires_director_approval,
      values.replacement_user_id,
      values.handover_note,
      values.contact_phone,
      values.reason,
      values.status,
    ],
  );
  const requestId = inserted.rows[0].id;
  await recordLeaveChange(client, {
    requestId,
    actorId: employeeId,
    action: "CREATED",
    after: values,
  });
  return requestId;
}

/** Tạo đơn nghỉ phép mới. */
export async function createLeaveRequestAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canSubmitPersonalRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền tạo đơn nghỉ phép." };
  }
  if (!currentUser.manager_id || currentUser.manager_id === currentUser.id) {
    return {
      error: "Bạn chưa được gán người duyệt hợp lệ. Vui lòng liên hệ quản trị nhân sự.",
    };
  }

  const parsed = createLeaveSchema.safeParse({
    startDate: formData.get("startDate"),
    endDate: formData.get("endDate"),
    startDayPart: formData.get("startDayPart") || "MORNING",
    endDayPart: formData.get("endDayPart") || "AFTERNOON",
    replacementUserId: formData.get("replacementUserId") || "",
    handoverNote: formData.get("handoverNote") || "",
    contactPhone: formData.get("contactPhone"),
    reason: formData.get("reason"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Dữ liệu không hợp lệ." };
  }
  const input = parsed.data;
  const periodError = getLeavePeriodError(input);
  if (periodError) return { error: periodError };
  if (input.replacementUserId === currentUser.id) {
    return { error: "Người thay thế phải là một nhân viên khác." };
  }

  let durationDays: number;
  try {
    durationDays = await calculateLeaveDurationWithHolidays(
      input.startDate,
      input.endDate,
      input.startDayPart,
      input.endDayPart,
    );
  } catch {
    return { error: "Khoảng ngày không hợp lệ." };
  }
  if (!isLeaveDurationAllowed(input, durationDays)) {
    return {
      error:
        "Khoảng thời gian bạn chọn không có ngày làm việc hợp lệ hoặc buổi kết thúc trước buổi bắt đầu.",
    };
  }

  const { signature, error: signatureError } = await resolveSignerSignature(
    currentUser.id,
    formData.get("signatureData"),
  );
  if (!signature) return { error: signatureError };

  let requestId: string;
  try {
    const result = await withTransaction(
      async (client): Promise<{ error: string } | { requestId: string }> => {
        await lockEmployeeLeave(client, currentUser.id);
        const check = await checkNewLeave(client, currentUser.id, input, durationDays);
        if ("error" in check) return check;

        const newRequestId = await insertLeave(client, currentUser.id, input, durationDays);
        if (check.noticeExceptionId) {
          await markNoticeExceptionUsed(client, check.noticeExceptionId, newRequestId);
        }
        await recordRequestSignature(client, {
          requestType: "LEAVE",
          requestId: newRequestId,
          signerRole: "APPLICANT",
          signerId: currentUser.id,
          signerName: currentUser.full_name,
          signature,
        });
        return { requestId: newRequestId };
      },
    );
    if ("error" in result) return result;
    requestId = result.requestId;
  } catch (error) {
    console.error("[Create Leave Error]", error);
    return {
      error: "Không thể tạo đơn nghỉ phép lúc này. Vui lòng thử lại sau.",
    };
  }

  await settleNotifications(requestId, {
    approvers: notifyLeaveApprovers(requestId),
    directors: notifyDirectorsOfNewLeave(requestId),
    teamLeads: notifyTeamLeadsOfLeave(requestId, "CREATED"),
  });
  revalidatePath("/leave");
  redirect("/leave");
}
