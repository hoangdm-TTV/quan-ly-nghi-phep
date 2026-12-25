"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import { loadLeaveInfo } from "@/lib/notifications/request-info";
import type { LeaveActionState } from "../action-state";
import {
  leaveSnapshotDetails,
  restoreApprovedLeaveSnapshot,
  type LeaveApprovedSnapshot,
} from "../approved-snapshot";
import { leaveRequestIdSchema } from "../request-schemas";
import { lockEmployeeLeave, recordLeaveChange } from "../request-store";
import { IN_REVIEW_LEAVE_STATUSES, LEAVE_STATUS, type LeaveStatus } from "../workflow";

type CancellableLeave = {
  id: string;
  employee_id: string;
  status: LeaveStatus;
  approved_snapshot: LeaveApprovedSnapshot | null;
};

async function lockCancellableLeave(
  client: PoolClient,
  requestId: string,
): Promise<CancellableLeave | undefined> {
  const result = await client.query<CancellableLeave>(
    `SELECT id, employee_id, status, start_date::text AS start_date, end_date::text AS end_date,
            duration_days::float AS duration_days, day_part, start_day_part,
            end_day_part, contact_phone, reason, approved_snapshot
       FROM leave_requests WHERE id = $1 FOR UPDATE`,
    [requestId],
  );
  return result.rows[0];
}

/** Huỷ bản cập nhật: khôi phục đơn đã duyệt, không xoá đơn. */
async function cancelRevision(
  client: PoolClient,
  current: CancellableLeave,
  snapshot: LeaveApprovedSnapshot,
): Promise<void> {
  const {
    approved_snapshot: _snapshot,
    employee_id: employeeId,
    id: requestId,
    ...revised
  } = current;
  await restoreApprovedLeaveSnapshot(client, requestId, snapshot);
  await recordLeaveChange(client, {
    requestId,
    actorId: employeeId,
    action: "REVISION_CANCELLED",
    before: revised,
    after: leaveSnapshotDetails(snapshot),
  });
}

/** Xoá hẳn đơn cùng dữ liệu liên quan; các bảng này không có khoá ngoại tới đơn. */
async function deleteLeave(client: PoolClient, requestId: string): Promise<void> {
  await client.query(
    "DELETE FROM request_change_history WHERE request_type = 'LEAVE' AND request_id = $1",
    [requestId],
  );
  await client.query(
    "DELETE FROM approval_history WHERE request_type = 'LEAVE' AND request_id = $1",
    [requestId],
  );
  await client.query(
    "DELETE FROM reminder_dispatches WHERE request_type = 'LEAVE' AND request_id = $1",
    [requestId],
  );
  await client.query("DELETE FROM notifications WHERE url = $1", [
    `/leave/${requestId}`,
  ]);
  await client.query(
    "DELETE FROM request_signatures WHERE request_type = 'LEAVE' AND request_id = $1",
    [requestId],
  );
  await client.query("DELETE FROM leave_requests WHERE id = $1", [requestId]);
}

/** Chủ đơn huỷ đơn đang chờ duyệt (xoá hẳn), hoặc huỷ bản cập nhật (khôi phục bản đã duyệt). */
export async function cancelPendingLeaveRequestAction(
  _prevState: LeaveActionState | null,
  formData: FormData,
): Promise<LeaveActionState> {
  const user = await requireAuth();
  const parsedId = leaveRequestIdSchema.safeParse(formData.get("requestId"));
  if (!parsedId.success) return { error: "Mã đơn không hợp lệ." };
  const requestId = parsedId.data;
  // Lấy trước thông tin báo Trưởng nhóm vì hủy đơn chờ duyệt sẽ xoá hẳn đơn.
  const deletedRequest = await loadLeaveInfo(requestId).catch(() => null);

  let revisionCancelled: boolean;
  try {
    const result = await withTransaction(
      async (client): Promise<{ error: string } | { revisionCancelled: boolean }> => {
        await lockEmployeeLeave(client, user.id);
        const current = await lockCancellableLeave(client, requestId);
        if (!current || current.employee_id !== user.id) {
          return { error: "Chỉ có thể hủy đơn đang chờ duyệt của chính bạn." };
        }
        const snapshot = current.approved_snapshot;
        if (snapshot && IN_REVIEW_LEAVE_STATUSES.includes(current.status)) {
          await cancelRevision(client, current, snapshot);
          return { revisionCancelled: true };
        }
        if (current.status !== LEAVE_STATUS.PENDING) {
          return { error: "Chỉ có thể hủy đơn đang chờ duyệt của chính bạn." };
        }
        await deleteLeave(client, requestId);
        return { revisionCancelled: false };
      },
    );
    if ("error" in result) return result;
    revisionCancelled = result.revisionCancelled;
  } catch (error) {
    console.error("[Cancel Leave Request Error]", error);
    return { error: "Không thể hủy đơn nghỉ phép lúc này." };
  }

  revalidatePath("/leave");
  revalidatePath(`/leave/${requestId}`);
  revalidatePath(`/leave/${requestId}/form`);
  revalidatePath("/approvals/leave");
  revalidatePath("/");
  // Hủy bản cập nhật: đọc lại đơn đã khôi phục; hủy hẳn: dùng thông tin lấy trước.
  if (revisionCancelled) {
    await settleNotifications(requestId, {
      teamLeads: notify("TEAM_LEADS_REVISION_CANCELLED", "LEAVE", requestId),
    });
  } else if (deletedRequest) {
    await settleNotifications(requestId, {
      teamLeads: notify("TEAM_LEADS_CANCELLED_BY_EMPLOYEE", "LEAVE", requestId, null, {
        request: deletedRequest,
      }),
    });
  }
  return { success: true, revisionCancelled };
}
