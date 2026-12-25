"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyLeaveApprovers,
  notifyTeamLeadsOfLeave,
  settleNotifications,
} from "@/lib/notifications/push";
import {
  refreshApplicantSignature,
  takeRequestSignaturesForRevision,
} from "@/lib/signatures/server";
import type { LeaveActionState } from "../action-state";
import type { LeaveApprovedSnapshot } from "../approved-snapshot";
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
import { editLeaveSchema, type EditLeaveInput } from "../request-schemas";
import {
  getActiveLeavePeriods,
  getLeaveBalance,
  lockEmployeeLeave,
  lockNoticeException,
  markNoticeExceptionUsed,
  recordLeaveChange,
} from "../request-store";
import { APPROVED_LEAVE_STATUSES, LEAVE_STATUS } from "../workflow";

type EditableLeave = Omit<LeaveApprovedSnapshot, "signatures"> & {
  id: string;
  employee_id: string;
};

async function lockEditableLeave(
  client: PoolClient,
  requestId: string,
): Promise<EditableLeave | undefined> {
  const result = await client.query<EditableLeave>(
    `SELECT id, employee_id, status, start_date::text AS start_date, end_date::text AS end_date,
            duration_days::float AS duration_days, day_part, start_day_part, end_day_part,
            contact_phone, reason, approver_id, requires_director_approval
       FROM leave_requests WHERE id = $1 FOR UPDATE`,
    [requestId],
  );
  return result.rows[0];
}

function isUnchanged(current: EditableLeave, input: EditLeaveInput): boolean {
  return (
    current.start_date === input.startDate &&
    current.end_date === input.endDate &&
    current.start_day_part === input.startDayPart &&
    current.end_day_part === input.endDayPart &&
    (current.contact_phone || "") === input.contactPhone &&
    (current.reason || "").trim() === input.reason
  );
}

/** Kiểm tra các điều kiện cần đọc DB; phải gọi khi đang giữ khoá của nhân viên. */
async function checkLeaveChange(
  client: PoolClient,
  current: EditableLeave,
  input: EditLeaveInput,
  durationDays: number,
): Promise<{ error: string } | { noticeExceptionId?: string }> {
  const employeeId = current.employee_id;
  let noticeExceptionId: string | undefined;
  if (
    input.startDate !== current.start_date &&
    isWithinLeaveNoticePeriod(input.startDate)
  ) {
    noticeExceptionId = await lockNoticeException(client, employeeId, input.startDate);
    if (!noticeExceptionId) {
      return {
        error:
          "Ngày bắt đầu mới phải được báo trước ít nhất 3 ngày. Hãy liên hệ Giám đốc để xin mở ngoại lệ cho ngày nghỉ này.",
      };
    }
  }

  const otherPeriods = await getActiveLeavePeriods(client, employeeId, current.id);
  if (hasOverlappingLeave(otherPeriods, input)) {
    return { error: "Khoảng ngày mới bị trùng với một đơn khác." };
  }

  const leaveYear = getLeaveYear(input.startDate);
  const balance = await getLeaveBalance(client, employeeId, leaveYear, current.id);
  if (getInsufficientBalance(balance, durationDays)) {
    return {
      error: `Hạn mức nghỉ phép năm ${leaveYear} không đủ cho khoảng ngày mới.`,
    };
  }
  return { noticeExceptionId };
}

/** Lưu bản đã duyệt (kèm chữ ký) rồi đưa đơn về chờ duyệt lại từ đầu. */
async function startRevision(client: PoolClient, current: EditableLeave): Promise<void> {
  const { id, employee_id: _employeeId, ...approved } = current;
  const snapshot: LeaveApprovedSnapshot = {
    ...approved,
    signatures: await takeRequestSignaturesForRevision(client, "LEAVE", id),
  };
  await client.query(
    `UPDATE leave_requests
        SET status = $3, approver_id = NULL, rejection_reason = NULL,
            approved_snapshot = $2::jsonb
      WHERE id = $1`,
    [id, JSON.stringify(snapshot), LEAVE_STATUS.PENDING],
  );
}

/** Ghi nội dung mới; trả về phần dữ liệu đã đổi để lưu lịch sử. */
async function saveLeaveContent(
  client: PoolClient,
  current: EditableLeave,
  input: EditLeaveInput,
  durationDays: number,
): Promise<object> {
  const requiresDirectorApproval = await requiresDirectorApprovalForLeave(client, {
    employeeId: current.employee_id,
    startDate: input.startDate,
    endDate: input.endDate,
    startDayPart: input.startDayPart,
    endDayPart: input.endDayPart,
    durationDays,
    excludeRequestId: current.id,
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
    contact_phone: input.contactPhone,
    reason: input.reason,
  };
  await client.query(
    `UPDATE leave_requests
        SET start_date = $1, end_date = $2, duration_days = $3, day_part = $4,
            start_day_part = $5, end_day_part = $6, requires_director_approval = $7,
            contact_phone = $8, reason = $9, updated_at = NOW()
      WHERE id = $10`,
    [
      values.start_date,
      values.end_date,
      values.duration_days,
      values.day_part,
      values.start_day_part,
      values.end_day_part,
      values.requires_director_approval,
      values.contact_phone,
      values.reason,
      current.id,
    ],
  );
  return values;
}

/** Chủ đơn sửa đơn đang chờ, hoặc gửi cập nhật cho đơn đã hoàn tất để duyệt lại. */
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
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Thông tin đơn không hợp lệ.",
    };
  }
  const input = parsed.data;
  const { requestId } = input;
  const periodError = getLeavePeriodError(input);
  if (periodError) return { error: periodError };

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
    return { error: "Khoảng ngày không có ngày làm việc." };
  }

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        await lockEmployeeLeave(client, user.id);
        const current = await lockEditableLeave(client, requestId);
        const isRevision =
          current !== undefined && APPROVED_LEAVE_STATUSES.includes(current.status);
        if (
          !current ||
          current.employee_id !== user.id ||
          (current.status !== LEAVE_STATUS.PENDING && !isRevision)
        ) {
          return {
            error:
              "Chỉ có thể sửa đơn đang chờ duyệt hoặc cập nhật đơn đã hoàn tất của chính bạn.",
          };
        }
        if (isRevision && isUnchanged(current, input)) {
          return { error: "Bạn chưa thay đổi nội dung nào của đơn." };
        }
        const check = await checkLeaveChange(client, current, input, durationDays);
        if ("error" in check) return check;

        if (isRevision) await startRevision(client, current);
        const saved = await saveLeaveContent(client, current, input, durationDays);
        if (check.noticeExceptionId) {
          await markNoticeExceptionUsed(client, check.noticeExceptionId, requestId);
        }
        await refreshApplicantSignature(client, "LEAVE", requestId, user.id);
        await recordLeaveChange(client, {
          requestId,
          actorId: user.id,
          action: isRevision ? "REVISED" : "UPDATED",
          before: current,
          after: saved,
        });
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Update Leave Request Error]", error);
    return { error: "Không thể cập nhật đơn nghỉ phép lúc này." };
  }

  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  revalidatePath("/approvals/leave");
  revalidatePath("/");
  await settleNotifications(requestId, {
    approvers: notifyLeaveApprovers(requestId),
    teamLeads: notifyTeamLeadsOfLeave(requestId, "UPDATED"),
  });
  return { success: true };
}
