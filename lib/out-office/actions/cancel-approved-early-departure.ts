"use server";

import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyEarlyDepartureChanged,
  settleNotifications,
} from "@/lib/notifications/push";
import { cancelCompletedInputSchema } from "@/lib/requests/cancel-completed";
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
  const parsed = cancelCompletedInputSchema.safeParse({
    requestId: formData.get("requestId"),
    cancelReason: formData.get("cancelReason"),
  });
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message || "Thông tin hủy đơn không hợp lệ." };
  }
  const { requestId, cancelReason } = parsed.data;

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
    earlyDepartureCancelled: notifyEarlyDepartureChanged(requestId, "CANCELLED"),
  });
  return { success: true };
}
