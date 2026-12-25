"use server";

import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { hasRole } from "@/lib/auth/roles";
import { getSafeUserById } from "@/lib/db/queries/users";
import { withTransaction } from "@/lib/db/transaction";
import {
  notifyOutOfficeRequester,
  settleNotifications,
} from "@/lib/notifications/push";
import type { SafeUser } from "@/lib/types/user";
import type { OutOfficeActionState } from "../action-state";
import { resolveReturnTime } from "../request-rules";
import { requestCommentSchema } from "../request-schemas";
import { recordOutOfficeApprovalHistory } from "../request-store";
import { revalidateReturnedOutOffice } from "../revalidate";
import type { OutOfficeStatus } from "../workflow";

type ReturningRequest = {
  employee_id: string;
  status: OutOfficeStatus;
  request_kind: string;
  approver_id: string | null;
  actual_departure_at: Date | null;
};

async function lockReturningRequest(
  client: PoolClient,
  requestId: string,
): Promise<ReturningRequest | undefined> {
  const result = await client.query<ReturningRequest>(
    `SELECT employee_id, status, request_kind, approver_id, actual_departure_at
       FROM out_office_requests
      WHERE id = $1
      FOR UPDATE`,
    [requestId],
  );
  return result.rows[0];
}

/** Lỗi về trạng thái đơn hoặc giờ về, hoặc null nếu xác nhận được. */
function getReturnError(request: ReturningRequest, returnAt: Date | null): string | null {
  if (request.status !== "APPROVED") {
    return "Đơn này không còn chờ xác nhận đã quay lại.";
  }
  if (request.request_kind !== "OUTING") {
    return "Chỉ đơn ra ngoài cần Kế toán xác nhận khi nhân viên quay lại.";
  }
  if (!request.actual_departure_at) {
    return "Bảo vệ cần xác nhận thời điểm ra ngoài trước khi xác nhận nhân viên đã về.";
  }
  if (returnAt && returnAt < request.actual_departure_at) {
    return "Giờ về không được sớm hơn giờ Bảo vệ xác nhận ra.";
  }
  return null;
}

async function isOnlyOneAccountantActive(client: PoolClient): Promise<boolean> {
  const result = await client.query<{ count: number }>(
    `SELECT COUNT(*)::int AS count
       FROM users
      WHERE 'ACCOUNTANT' = ANY(roles)
        AND is_active = TRUE
        AND employment_status = 'ACTIVE'`,
  );
  return result.rows[0]?.count === 1;
}

/**
 * Admin/Kế toán xác nhận cho người khác. Đơn của Kế toán duy nhất trong công ty thì
 * Trưởng phòng/Giám đốc đã duyệt đơn đó xác nhận thay.
 */
async function canConfirmReturn(
  client: PoolClient,
  user: SafeUser,
  applicant: SafeUser,
  approverId: string | null,
): Promise<boolean> {
  if (hasRole(user, "ADMIN") || hasRole(user, "ACCOUNTANT")) {
    return user.id !== applicant.id;
  }
  return (
    (hasRole(user, "MANAGER") || hasRole(user, "DIRECTOR")) &&
    hasRole(applicant, "ACCOUNTANT") &&
    approverId === user.id &&
    (await isOnlyOneAccountantActive(client))
  );
}

/**
 * Kế toán hoặc Admin xác nhận nhân viên đã quay lại sau khi đơn được duyệt.
 * Có thể nhập giờ về thực tế (khi xác nhận muộn), bắt buộc kèm lý do.
 */
export async function confirmOutOfficeReturnAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const currentUser = await requireAuth();
  const parsed = requestCommentSchema.safeParse({
    requestId: formData.get("requestId"),
    comment: formData.get("comment") || undefined,
  });
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message || "Thông tin xác nhận không hợp lệ.",
    };
  }
  const { requestId } = parsed.data;
  const returnTime = resolveReturnTime(
    String(formData.get("returnAt") || "").trim(),
    parsed.data.comment || null,
  );
  if ("error" in returnTime) return returnTime;
  const { returnAt, comment } = returnTime;

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        const request = await lockReturningRequest(client, requestId);
        if (!request) return { error: "Không tìm thấy đơn xin ra ngoài." };
        const returnError = getReturnError(request, returnAt);
        if (returnError) return { error: returnError };
        const applicant = await getSafeUserById(request.employee_id, client);
        if (!applicant) {
          return { error: "Không tìm thấy thông tin nhân viên tạo đơn." };
        }
        if (!(await canConfirmReturn(client, currentUser, applicant, request.approver_id))) {
          return { error: "Bạn không có quyền xác nhận đơn ra ngoài này." };
        }

        const updated = await client.query(
          `UPDATE out_office_requests
              SET status = 'COMPLETED',
                  actual_return_at = COALESCE($2::timestamptz, NOW()),
                  return_method = 'ACCOUNTANT',
                  updated_at = NOW()
            WHERE id = $1 AND status = 'APPROVED'`,
          [requestId, returnAt],
        );
        if (updated.rowCount !== 1) {
          return { error: "Đơn đã được xử lý. Vui lòng tải lại trang." };
        }
        await recordOutOfficeApprovalHistory(client, {
          requestId,
          approverId: currentUser.id,
          action: "RETURN_CONFIRMED",
          comment,
        });
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Confirm Out Office Return Error]", error);
    return { error: "Không thể xác nhận đơn lúc này. Vui lòng thử lại sau." };
  }

  revalidateReturnedOutOffice(requestId);
  await settleNotifications(requestId, {
    requester: notifyOutOfficeRequester(requestId, "COMPLETED"),
  });
  return { success: true };
}
