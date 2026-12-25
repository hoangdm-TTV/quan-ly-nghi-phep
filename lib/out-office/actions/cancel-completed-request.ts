"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import {
  cancelCompletedInputSchema,
  cancelCompletedRequest,
} from "@/lib/requests/cancel-completed";
import type { OutOfficeActionState } from "../action-state";

/** Kế toán huỷ đơn ra ngoài / đi muộn / về sớm đã hoàn tất (chuyển sang "Đã huỷ", không xoá). */
export async function cancelCompletedOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = cancelCompletedInputSchema.safeParse({
    requestId: formData.get("requestId"),
    cancelReason: formData.get("cancelReason"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Thông tin huỷ đơn không hợp lệ.",
    };
  }
  const { requestId, cancelReason } = parsed.data;
  const result = await cancelCompletedRequest(user, "OUT_OFFICE", requestId, cancelReason);
  if (result.error) return { error: result.error };

  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath(`/out-office/${requestId}/form`);
  revalidatePath("/");
  await settleNotifications(requestId, {
    requester: notify(
      "REQUESTER_CANCELLED_BY_ACCOUNTANT",
      "OUT_OFFICE",
      requestId,
      null,
      { reason: cancelReason },
    ),
    teamLeads: notify("TEAM_LEADS_CANCELLED_BY_ACCOUNTANT", "OUT_OFFICE", requestId),
  });
  return { success: true };
}
