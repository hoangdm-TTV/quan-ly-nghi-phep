"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import { refreshApplicantSignature } from "@/lib/signatures/server";
import type { OutOfficeActionState } from "../action-state";
import { calculateEstimatedHours } from "../calculator";
import {
  exceedsHourLimit,
  HOUR_LIMIT_ERROR,
  NO_WORKING_HOURS_ERROR,
  resolveReasonType,
  SHIFT_END,
} from "../request-rules";
import { editOutOfficeSchema, type EditOutOfficeInput } from "../request-schemas";
import {
  hasOverlappingOutOffice,
  lockEmployeeOutOffice,
  lockOwnPendingRequest,
  recordOutOfficeChange,
  type EditableOutOffice,
} from "../request-store";
import type { OutOfficeReasonType } from "../workflow";

/** Kiểm tra nội dung mới theo loại đơn đang lưu; phải gọi khi đang giữ khoá của nhân viên. */
async function checkChange(
  client: PoolClient,
  current: EditableOutOffice,
  input: EditOutOfficeInput,
  hours: number,
): Promise<{ error: string } | { reasonType: OutOfficeReasonType }> {
  const reasonType = resolveReasonType(current.request_kind, input.reasonType);
  if (!reasonType) return { error: "Vui lòng chọn mục đích ra ngoài." };
  if (current.request_kind === "EARLY_DEPARTURE" && input.endTime !== SHIFT_END) {
    return { error: "Giờ kết thúc làm của đơn về sớm phải là 18:00." };
  }
  if (exceedsHourLimit(current.request_kind, reasonType, hours)) {
    return { error: HOUR_LIMIT_ERROR };
  }
  if (await hasOverlappingOutOffice(client, current.employee_id, input, current.id)) {
    return { error: "Khung giờ mới bị trùng với một đơn ra ngoài khác." };
  }
  return { reasonType };
}

/** Ghi nội dung mới, ký lại và lưu lịch sử trước/sau. */
async function saveChange(
  client: PoolClient,
  current: EditableOutOffice,
  input: EditOutOfficeInput,
  hours: number,
  reasonType: OutOfficeReasonType,
): Promise<void> {
  const values = {
    request_date: input.requestDate,
    start_time: input.startTime,
    end_time: input.endTime,
    estimated_hours: hours,
    reason_type: reasonType,
    reason: input.reason,
  };
  await client.query(
    `UPDATE out_office_requests
        SET request_date = $1, start_time = $2, end_time = $3,
            estimated_hours = $4, reason_type = $5, reason = $6, updated_at = NOW()
      WHERE id = $7`,
    [
      values.request_date,
      values.start_time,
      values.end_time,
      values.estimated_hours,
      values.reason_type,
      values.reason,
      current.id,
    ],
  );
  await refreshApplicantSignature(client, "OUT_OFFICE", current.id, current.employee_id);
  await recordOutOfficeChange(client, {
    requestId: current.id,
    actorId: current.employee_id,
    action: "UPDATED",
    before: current,
    after: values,
  });
}

/** Chủ đơn sửa đơn đang chờ duyệt. */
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
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Thông tin đơn không hợp lệ.",
    };
  }
  const input = parsed.data;
  const { requestId } = input;
  let hours: number;
  try {
    hours = calculateEstimatedHours(input.startTime, input.endTime);
  } catch {
    return { error: "Khoảng giờ không hợp lệ." };
  }
  if (hours === 0) return { error: NO_WORKING_HOURS_ERROR };

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        await lockEmployeeOutOffice(client, user.id);
        const current = await lockOwnPendingRequest(client, requestId, user.id);
        if (!current) {
          return { error: "Chỉ có thể sửa đơn đang chờ duyệt của chính bạn." };
        }
        const check = await checkChange(client, current, input, hours);
        if ("error" in check) return check;
        await saveChange(client, current, input, hours, check.reasonType);
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Update Out Office Request Error]", error);
    return { error: "Không thể cập nhật đơn ra ngoài lúc này." };
  }

  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office");
  revalidatePath("/");
  await settleNotifications(requestId, {
    approvers: notify("APPROVERS_REVIEW_NEEDED", "OUT_OFFICE", requestId),
    teamLeads: notify("TEAM_LEADS_UPDATED", "OUT_OFFICE", requestId),
  });
  return { success: true };
}
