"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { canConfirmOutOfficeDepartures } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyOutOfficeAccountantsOfReturnConfirmation,
  notifyOutOfficeRequester,
  settleNotifications,
} from "@/lib/notifications/push";
import type { OutOfficeActionState } from "../action-state";
import { outOfficeRequestIdSchema } from "../request-schemas";
import { recordOutOfficeApprovalHistory } from "../request-store";
import type { OutOfficeRequestKind, OutOfficeStatus } from "../workflow";

/** Khoá đơn và kiểm tra đã đến lúc xác nhận ra chưa. */
async function lockForDeparture(
  client: PoolClient,
  requestId: string,
  userId: string,
): Promise<{ error: string } | { requestKind: OutOfficeRequestKind }> {
  const result = await client.query<{
    employee_id: string;
    status: OutOfficeStatus;
    request_kind: OutOfficeRequestKind;
    actual_departure_at: Date | null;
    is_future: boolean;
  }>(
    `SELECT employee_id, status, request_kind, actual_departure_at,
            request_date > (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date AS is_future
       FROM out_office_requests WHERE id = $1 FOR UPDATE`,
    [requestId],
  );
  const request = result.rows[0];
  if (!request) return { error: "Không tìm thấy đơn." };
  if (request.employee_id === userId) {
    return { error: "Không thể tự xác nhận đơn của mình." };
  }
  if (request.status !== "APPROVED" || request.actual_departure_at) {
    return { error: "Đơn chưa được duyệt hoặc thời điểm ra đã được xác nhận." };
  }
  if (request.is_future) {
    return { error: "Chưa đến ngày ra ngoài của đơn này, không thể xác nhận." };
  }
  return { requestKind: request.request_kind };
}

/** Bảo vệ xác nhận thời điểm nhân viên thực tế bắt đầu ra ngoài. */
export async function confirmOutOfficeDepartureAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  if (!canConfirmOutOfficeDepartures(user)) {
    return { error: "Chỉ Bảo vệ mới có quyền xác nhận thời điểm ra ngoài." };
  }
  const parsedId = outOfficeRequestIdSchema.safeParse(formData.get("requestId"));
  if (!parsedId.success) return { error: "Mã đơn không hợp lệ." };
  const requestId = parsedId.data;

  let requestKind: OutOfficeRequestKind;
  try {
    const result = await withTransaction(async (client) => {
      const locked = await lockForDeparture(client, requestId, user.id);
      if ("error" in locked) return locked;
      // Về sớm không quay lại nên hoàn tất ngay khi ra.
      await client.query(
        `UPDATE out_office_requests
            SET actual_departure_at = NOW(), departure_confirmed_by = $1,
                status = CASE WHEN request_kind = 'EARLY_DEPARTURE' THEN 'COMPLETED' ELSE status END,
                updated_at = NOW()
          WHERE id = $2`,
        [user.id, requestId],
      );
      await recordOutOfficeApprovalHistory(client, {
        requestId,
        approverId: user.id,
        action: "DEPARTURE_CONFIRMED",
        comment: null,
      });
      return locked;
    });
    if ("error" in result) return result;
    requestKind = result.requestKind;
  } catch (error) {
    console.error("[Confirm Out Office Departure Error]", error);
    return { error: "Không thể xác nhận lúc này. Vui lòng thử lại sau." };
  }

  revalidatePath("/approvals/out-office/departures");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/");
  await settleNotifications(
    requestId,
    requestKind === "EARLY_DEPARTURE"
      ? { requester: notifyOutOfficeRequester(requestId, "COMPLETED") }
      : { accountants: notifyOutOfficeAccountantsOfReturnConfirmation(requestId) },
  );
  return { success: true };
}
