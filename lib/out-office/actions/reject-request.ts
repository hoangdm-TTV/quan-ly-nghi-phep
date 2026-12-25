"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canApproveOutOfficeRequests } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyOutOfficeRequester,
  settleNotifications,
} from "@/lib/notifications/push";
import type { OutOfficeActionState } from "../action-state";
import { outOfficeRequestIdSchema } from "../request-schemas";
import {
  lockOutOfficeForReview,
  recordOutOfficeApprovalHistory,
} from "../request-store";
import { evaluateOutOfficeRejection } from "../workflow";

const rejectionInputSchema = z.object({
  requestId: outOfficeRequestIdSchema,
  rejectionReason: z
    .string()
    .trim()
    .min(5, "Lý do từ chối cần ít nhất 5 ký tự.")
    .max(1000, "Lý do từ chối không được vượt quá 1000 ký tự."),
});

/** Từ chối đơn ra ngoài / về sớm. */
export async function rejectOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  if (!canApproveOutOfficeRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền từ chối đơn ra ngoài." };
  }
  const parsed = rejectionInputSchema.safeParse({
    requestId: formData.get("requestId"),
    rejectionReason: formData.get("rejectionReason"),
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Thông tin từ chối không hợp lệ.",
    };
  }
  const { requestId, rejectionReason } = parsed.data;

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        const context = await lockOutOfficeForReview(client, requestId);
        if ("error" in context) return context;
        const evaluation = evaluateOutOfficeRejection(
          currentUser,
          context.applicant,
          context.status,
        );
        if (!evaluation.allowed) {
          return {
            error: evaluation.reason || "Bạn không có thẩm quyền từ chối đơn này.",
          };
        }
        await client.query(
          `UPDATE out_office_requests
              SET status = 'REJECTED', approver_id = $1, rejection_reason = $2, updated_at = NOW()
            WHERE id = $3`,
          [currentUser.id, rejectionReason, requestId],
        );
        await recordOutOfficeApprovalHistory(client, {
          requestId,
          approverId: currentUser.id,
          action: "REJECTED",
          comment: rejectionReason,
        });
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Reject Gate Pass Error]", error);
    return { error: "Có lỗi xảy ra khi từ chối đơn. Vui lòng thử lại sau." };
  }

  revalidatePath("/approvals/out-office");
  revalidatePath(`/out-office/${requestId}`);
  await settleNotifications(requestId, {
    requester: notifyOutOfficeRequester(requestId, "REJECTED"),
  });
  return { success: true };
}
