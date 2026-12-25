"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canManageLeaveNoticeExceptions } from "@/lib/auth/roles";
import { addDays, formatIsoDateVN } from "@/lib/date-time";
import { pool } from "@/lib/db/pool";
import { isRealDate } from "@/lib/validation/date";
import type { LeaveNoticeExceptionActionState } from "../action-state";
import {
  getMinimumLeaveStartDate,
  getVietnamDateOnly,
  isWithinLeaveNoticePeriod,
} from "../notice-period";

const PAST_EXCEPTION_GRACE_DAYS = 3;
const PAST_EXCEPTION_MAX_DAYS_BACK = 60;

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
  if (leaveStartDate < addDays(today, -PAST_EXCEPTION_MAX_DAYS_BACK)) {
    return {
      error: `Chỉ mở ngoại lệ cho ngày nghỉ trong vòng ${PAST_EXCEPTION_MAX_DAYS_BACK} ngày trở lại.`,
    };
  }
  // Ngày đã qua: cho nhân viên PAST_EXCEPTION_GRACE_DAYS ngày để nộp đơn bổ sung.
  const expiryDate =
    leaveStartDate < today
      ? addDays(today, PAST_EXCEPTION_GRACE_DAYS)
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
