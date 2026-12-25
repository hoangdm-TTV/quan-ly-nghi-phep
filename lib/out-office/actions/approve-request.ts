"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { canApproveOutOfficeRequests } from "@/lib/auth/roles";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyOutOfficeRequester,
  notifyOutOfficeSecurityOfApprovedRequest,
  settleNotifications,
} from "@/lib/notifications/push";
import { recordRequestSignature, type SignerRole } from "@/lib/signatures/server";
import type { SafeUser } from "@/lib/types/user";
import type { OutOfficeActionState } from "../action-state";
import { requestCommentSchema } from "../request-schemas";
import {
  lockOutOfficeForReview,
  recordOutOfficeApprovalHistory,
} from "../request-store";
import {
  evaluateOutOfficeApproval,
  type OutOfficeEvaluation,
  type OutOfficeStatus,
} from "../workflow";

type ApprovalAction = NonNullable<OutOfficeEvaluation["action"]>;

function getSignerRole(action: ApprovalAction): SignerRole {
  if (action === "APPROVED_ADMIN") return "ADMIN";
  if (action === "APPROVED_DIRECTOR") return "DIRECTOR";
  return "LEAD";
}

async function saveApproval(
  client: PoolClient,
  approver: SafeUser,
  requestId: string,
  nextStatus: OutOfficeStatus,
  action: ApprovalAction,
  comment: string | null,
): Promise<void> {
  await client.query(
    `UPDATE out_office_requests
        SET status = $1, approver_id = $2, updated_at = NOW()
      WHERE id = $3`,
    [nextStatus, approver.id, requestId],
  );
  await recordRequestSignature(client, {
    requestType: "OUT_OFFICE",
    requestId,
    signerRole: getSignerRole(action),
    signerId: approver.id,
    signerName: approver.full_name,
    signature: null,
  });
  await recordOutOfficeApprovalHistory(client, {
    requestId,
    approverId: approver.id,
    action,
    comment,
  });
}

/** Phê duyệt đơn ra ngoài / về sớm. */
export async function approveOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  if (!canApproveOutOfficeRequests(currentUser)) {
    return { error: "Tài khoản này không có quyền duyệt đơn ra ngoài." };
  }
  const parsed = requestCommentSchema.safeParse({
    requestId: formData.get("requestId"),
    comment: formData.get("comment") || undefined,
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Thông tin phê duyệt không hợp lệ.",
    };
  }
  const { requestId } = parsed.data;
  const comment = parsed.data.comment || null;

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        const context = await lockOutOfficeForReview(client, requestId);
        if ("error" in context) return context;
        const { allowed, nextStatus, action, reason } = evaluateOutOfficeApproval(
          currentUser,
          context.applicant,
          context.status,
        );
        if (!allowed || !nextStatus || !action) {
          return { error: reason || "Bạn không có thẩm quyền xử lý đơn này." };
        }
        await saveApproval(client, currentUser, requestId, nextStatus, action, comment);
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Approve Gate Pass Error]", error);
    return { error: "Có lỗi xảy ra khi phê duyệt đơn. Vui lòng thử lại sau." };
  }

  revalidatePath("/approvals/out-office");
  revalidatePath(`/out-office/${requestId}`);
  await settleNotifications(requestId, {
    requester: notifyOutOfficeRequester(requestId, "APPROVED"),
    security: notifyOutOfficeSecurityOfApprovedRequest(requestId),
  });
  return { success: true };
}
