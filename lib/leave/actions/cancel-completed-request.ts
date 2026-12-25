"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import {
  cancelCompletedInputSchema,
  cancelCompletedRequest,
} from "@/lib/requests/cancel-completed";
import type { LeaveActionState } from "../action-state";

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
  await settleNotifications(requestId, {
    requester: notify(
      "REQUESTER_CANCELLED_BY_ACCOUNTANT",
      "LEAVE",
      requestId,
      null,
      { reason: cancelReason },
    ),
    teamLeads: notify("TEAM_LEADS_CANCELLED_BY_ACCOUNTANT", "LEAVE", requestId),
  });
  return { success: true };
}
