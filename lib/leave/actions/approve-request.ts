"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/permissions";
import { canApproveWorkflowRequests } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyLeaveApprovers,
  notifyLeaveRequester,
  settleNotifications,
} from "@/lib/notifications/push";
import {
  hasApplicantSignature,
  recordRequestSignature,
  type SignerRole,
} from "@/lib/signatures/server";
import type { SafeUser } from "@/lib/types/user";
import type { LeaveActionState } from "../action-state";
import { leaveRequestIdSchema } from "../request-schemas";
import { lockLeaveForReview, recordLeaveApprovalHistory } from "../review-store";
import {
  APPROVED_LEAVE_STATUSES,
  evaluateLeaveApproval,
  LEAVE_STATUS,
  type ApprovalAction,
  type LeaveStatus,
} from "../workflow";

const approvalInputSchema = z.object({
  requestId: leaveRequestIdSchema,
  comment: z
    .string()
    .trim()
    .max(1000, "Ghi chú không được vượt quá 1000 ký tự.")
    .optional(),
});

function getSignerRole(action: ApprovalAction): SignerRole {
  if (action === "APPROVED_ADMIN") return "ADMIN";
  if (action === "APPROVED_DIRECTOR") return "DIRECTOR";
  return "LEAD";
}

async function saveApproval(
  client: PoolClient,
  approver: SafeUser,
  requestId: string,
  nextStatus: LeaveStatus,
  action: ApprovalAction,
  comment: string | null,
): Promise<void> {
  // Duyệt xong bản cập nhật thì bỏ bản đã duyệt cũ đang lưu.
  await client.query(
    `UPDATE leave_requests
        SET status = $1, approver_id = $2, updated_at = NOW(),
            approved_snapshot = CASE
              WHEN $1::varchar = ANY($4::varchar[]) THEN NULL
              ELSE approved_snapshot
            END
      WHERE id = $3`,
    [nextStatus, approver.id, requestId, APPROVED_LEAVE_STATUSES],
  );
  await recordRequestSignature(client, {
    requestType: "LEAVE",
    requestId,
    signerRole: getSignerRole(action),
    signerId: approver.id,
    signerName: approver.full_name,
    signature: null,
  });
  await recordLeaveApprovalHistory(client, {
    requestId,
    approverId: approver.id,
    action,
    comment,
  });
}

/** Phê duyệt đơn nghỉ phép. */
export async function approveLeaveRequestAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const currentUser = await requireAuth();
  if (!canApproveWorkflowRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền duyệt đơn nghỉ phép." };
  }
  const parsed = approvalInputSchema.safeParse({
    requestId: formData.get("requestId"),
    comment: formData.get("comment") || undefined,
  });
  if (!parsed.success) {
    return {
      error:
        parsed.error.issues[0]?.message || "Thông tin phê duyệt không hợp lệ.",
    };
  }
  const { requestId, comment } = parsed.data;

  let nextStatus: LeaveStatus;
  try {
    const result = await withTransaction(
      async (client): Promise<{ error: string } | { nextStatus: LeaveStatus }> => {
        const context = await lockLeaveForReview(client, requestId, currentUser);
        if ("error" in context) return context;

        const evaluation = evaluateLeaveApproval(
          currentUser,
          context.applicant,
          context.leaveRequest.status,
          context.leaveRequest.requires_director_approval,
          context.directorDirectApproval,
        );
        if (!evaluation.allowed || !evaluation.nextStatus || !evaluation.action) {
          return {
            error:
              evaluation.reason || "Bạn không có thẩm quyền phê duyệt đơn này.",
          };
        }

        // Đơn đã ký online hoàn tất ngay khi duyệt xong; đơn cũ (chưa có chữ ký
        // người làm đơn) vẫn chờ nộp giấy như trước.
        const signedOnline =
          evaluation.nextStatus === LEAVE_STATUS.WAITING_FOR_DOC &&
          (await hasApplicantSignature(client, "LEAVE", requestId));
        const status = signedOnline ? LEAVE_STATUS.COMPLETED : evaluation.nextStatus;

        await saveApproval(
          client,
          currentUser,
          requestId,
          status,
          evaluation.action,
          comment || null,
        );
        return { nextStatus: status };
      },
    );
    if ("error" in result) return result;
    nextStatus = result.nextStatus;
  } catch (error) {
    console.error("[Approve Leave Error]", error);
    return {
      error:
        "Có lỗi xảy ra trong quá trình xử lý phê duyệt. Vui lòng thử lại sau.",
    };
  }

  await settleNotifications(requestId, {
    ...(nextStatus === LEAVE_STATUS.APPROVED_BY_LEAD
      ? { approvers: notifyLeaveApprovers(requestId) }
      : {}),
    requester: notifyLeaveRequester(
      requestId,
      nextStatus === LEAVE_STATUS.APPROVED_BY_LEAD ||
        nextStatus === LEAVE_STATUS.COMPLETED
        ? nextStatus
        : LEAVE_STATUS.WAITING_FOR_DOC,
    ),
  });
  revalidatePath("/approvals/leave");
  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  return { success: true };
}
