"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import { cancelCompletedInputSchema } from "@/lib/requests/cancel-completed";
import type { OutOfficeActionState } from "../action-state";
import { lockOutOfficeForReview, markOutOfficeCancelled } from "../request-store";
import { revalidateChangedOutOffice } from "../revalidate";
import { canTeamLeadCancelOutOffice, type OutOfficeStatus } from "../workflow";

/**
 * Trưởng nhóm hủy đơn ra ngoài / đi muộn / về sớm của thành viên team khi đơn chưa
 * hoàn tất (Chờ duyệt, Đã duyệt, Đã ghi nhận). Đơn chuyển "Đã hủy", không xoá.
 */
export async function cancelOutOfficeByTeamLeadAction(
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

  let previousStatus: OutOfficeStatus;
  try {
    const result = await withTransaction(
      async (client): Promise<{ error: string } | { previousStatus: OutOfficeStatus }> => {
        const context = await lockOutOfficeForReview(client, requestId);
        // Đơn không tồn tại cũng báo như không có quyền.
        if (
          "error" in context ||
          !canTeamLeadCancelOutOffice(user, context.applicant, context.status)
        ) {
          return {
            error:
              "Chỉ Trưởng nhóm phụ trách mới hủy được đơn của thành viên, khi đơn chưa hoàn tất.",
          };
        }
        await markOutOfficeCancelled(client, {
          requestId,
          actorId: user.id,
          previousStatus: context.status,
          cancelReason,
        });
        return { previousStatus: context.status };
      },
    );
    if ("error" in result) return result;
    previousStatus = result.previousStatus;
  } catch (error) {
    console.error("[Team Lead Cancel Out Office Error]", error);
    return { error: "Không thể hủy đơn lúc này. Vui lòng thử lại sau." };
  }

  revalidateChangedOutOffice(requestId);
  revalidatePath(`/out-office/${requestId}/form`);
  const details = {
    reason: cancelReason,
    includeSecurity: previousStatus === "APPROVED",
  };
  await settleNotifications(requestId, {
    requester: notify("REQUESTER_CANCELLED_BY_TEAM_LEAD", "OUT_OFFICE", requestId, user.id, details),
    others: notify("OTHERS_CANCELLED_BY_TEAM_LEAD", "OUT_OFFICE", requestId, user.id, details),
  });
  return { success: true };
}
