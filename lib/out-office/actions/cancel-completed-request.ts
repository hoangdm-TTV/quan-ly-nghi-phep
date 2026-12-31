"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import {
  parseCancelForm,
  cancelCompletedRequest,
} from "@/lib/requests/cancel-completed";
import type { OutOfficeActionState } from "../action-state";

/** Kế toán huỷ đơn ra ngoài / đi muộn / về sớm đã hoàn tất (chuyển sang "Đã huỷ", không xoá). */
export async function cancelCompletedOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = parseCancelForm(formData);
  if ("error" in parsed) return parsed;
  const { requestId, cancelReason } = parsed;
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
