"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canApproveWorkflowRequests } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyLeaveRequester,
  settleNotifications,
} from "@/lib/notifications/push";
import type { LeaveActionState } from "../action-state";
import {
  leaveSnapshotDetails,
  restoreApprovedLeaveSnapshot,
  type LeaveApprovedSnapshot,
} from "../approved-snapshot";
import { leaveRequestIdSchema } from "../request-schemas";
import { recordLeaveChange } from "../request-store";
import {
  lockLeaveForReview,
  recordLeaveApprovalHistory,
  type LeaveUnderReview,
} from "../review-store";
import { evaluateLeaveRejection, LEAVE_STATUS } from "../workflow";

const rejectionInputSchema = z.object({
  requestId: leaveRequestIdSchema,
  rejectionReason: z
    .string()
    .trim()
    .min(5, "Lý do từ chối cần ít nhất 5 ký tự.")
    .max(1000, "Lý do từ chối không được vượt quá 1000 ký tự."),
});

/** Từ chối bản cập nhật: giữ nguyên đơn như bản đã duyệt trước đó. */
async function rejectRevision(
  client: PoolClient,
  requestId: string,
  reviewerId: string,
  revised: LeaveUnderReview,
  snapshot: LeaveApprovedSnapshot,
): Promise<void> {
  await restoreApprovedLeaveSnapshot(client, requestId, snapshot);
  await recordLeaveChange(client, {
    requestId,
    actorId: reviewerId,
    action: "REVISION_REJECTED",
    before: {
      start_date: revised.start_date,
      end_date: revised.end_date,
      duration_days: revised.duration_days,
      day_part: revised.day_part,
      start_day_part: revised.start_day_part,
      end_day_part: revised.end_day_part,
      contact_phone: revised.contact_phone,
      reason: revised.reason,
    },
    after: leaveSnapshotDetails(snapshot),
  });
}

/** Từ chối đơn nghỉ phép. */
export async function rejectLeaveRequestAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canApproveWorkflowRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền từ chối đơn nghỉ phép." };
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

  let revisionRejected: boolean;
  try {
    const result = await withTransaction(
      async (client): Promise<{ error: string } | { revisionRejected: boolean }> => {
        const context = await lockLeaveForReview(client, requestId, currentUser);
        if ("error" in context) return context;
        const { leaveRequest } = context;

        const evaluation = evaluateLeaveRejection(
          currentUser,
          context.applicant,
          leaveRequest.status,
          leaveRequest.requires_director_approval,
          context.directorDirectApproval,
        );
        if (!evaluation.allowed) {
          return {
            error: evaluation.reason || "Bạn không có thẩm quyền từ chối đơn này.",
          };
        }

        const snapshot = leaveRequest.approved_snapshot;
        if (snapshot) {
          await rejectRevision(client, requestId, currentUser.id, leaveRequest, snapshot);
        } else {
          await client.query(
            `UPDATE leave_requests
                SET status = $1, approver_id = $2, rejection_reason = $3, updated_at = NOW()
              WHERE id = $4`,
            [LEAVE_STATUS.REJECTED, currentUser.id, rejectionReason, requestId],
          );
        }
        await recordLeaveApprovalHistory(client, {
          requestId,
          approverId: currentUser.id,
          action: "REJECTED",
          comment: rejectionReason,
        });
        return { revisionRejected: Boolean(snapshot) };
      },
    );
    if ("error" in result) return result;
    revisionRejected = result.revisionRejected;
  } catch (error) {
    console.error("[Reject Leave Error]", error);
    return {
      error: "Có lỗi xảy ra trong quá trình từ chối đơn. Vui lòng thử lại sau.",
    };
  }

  revalidatePath("/approvals/leave");
  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  await settleNotifications(requestId, {
    requester: notifyLeaveRequester(
      requestId,
      revisionRejected ? "REVISION_REJECTED" : LEAVE_STATUS.REJECTED,
    ),
  });
  return { success: true };
}
