"use server";

import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import { parseCancelForm } from "@/lib/requests/cancel-completed";
import type { OutOfficeActionState } from "../action-state";
import {
  EARLY_DEPARTURE_LOCKED_ERROR,
  lockChangeableEarlyDeparture,
} from "../early-departure-store";
import { markOutOfficeCancelled } from "../request-store";
import { revalidateChangedOutOffice } from "../revalidate";

/** Người nộp hủy đơn về sớm đã duyệt (Bảo vệ chưa xác nhận): đơn chuyển sang "Đã hủy". */
export async function cancelApprovedEarlyDepartureAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsed = parseCancelForm(formData);
  if ("error" in parsed) return parsed;
  const { requestId, cancelReason } = parsed;

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        const current = await lockChangeableEarlyDeparture(client, requestId, user.id);
        if (!current) return { error: EARLY_DEPARTURE_LOCKED_ERROR };
        await markOutOfficeCancelled(client, {
          requestId,
          actorId: user.id,
          previousStatus: current.status,
          cancelReason,
        });
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Cancel Approved Early Departure Error]", error);
    return { error: "Không thể hủy đơn về sớm lúc này. Vui lòng thử lại sau." };
  }

  revalidateChangedOutOffice(requestId);
  await settleNotifications(requestId, {
    earlyDepartureCancelled: notify("OTHERS_EARLY_DEPARTURE_CANCELLED", "OUT_OFFICE", requestId),
  });
  return { success: true };
}
