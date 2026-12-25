"use server";

import { revalidatePath } from "next/cache";
import type { PoolClient } from "pg";
import { requireAuth } from "@/lib/auth/permissions";
import { withTransaction } from "@/lib/db/transaction";
import { notify, settleNotifications } from "@/lib/notifications/notify";
import { loadOutOfficeInfo } from "@/lib/notifications/request-info";
import type { OutOfficeActionState } from "../action-state";
import { outOfficeRequestIdSchema } from "../request-schemas";
import { lockEmployeeOutOffice, lockOwnPendingRequest } from "../request-store";

/** Xoá hẳn đơn cùng dữ liệu liên quan; các bảng này không có khoá ngoại tới đơn. */
async function deleteRequest(client: PoolClient, requestId: string): Promise<void> {
  await client.query(
    "DELETE FROM request_change_history WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
    [requestId],
  );
  await client.query(
    "DELETE FROM approval_history WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
    [requestId],
  );
  await client.query(
    "DELETE FROM reminder_dispatches WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
    [requestId],
  );
  await client.query("DELETE FROM notifications WHERE url = $1", [
    `/out-office/${requestId}`,
  ]);
  await client.query(
    "DELETE FROM request_signatures WHERE request_type = 'OUT_OFFICE' AND request_id = $1",
    [requestId],
  );
  await client.query("DELETE FROM out_office_requests WHERE id = $1", [requestId]);
}

/** Chủ đơn huỷ đơn đang chờ duyệt (xoá hẳn). */
export async function cancelPendingOutOfficeRequestAction(
  _prevState: OutOfficeActionState | null,
  formData: FormData,
): Promise<OutOfficeActionState> {
  const user = await requireAuth();
  const parsedId = outOfficeRequestIdSchema.safeParse(formData.get("requestId"));
  if (!parsedId.success) return { error: "Mã đơn không hợp lệ." };
  const requestId = parsedId.data;
  // Lấy trước thông tin báo Trưởng nhóm vì hủy đơn chờ duyệt sẽ xoá hẳn đơn.
  const deletedRequest = await loadOutOfficeInfo(requestId).catch(() => null);

  try {
    const failure = await withTransaction(
      async (client): Promise<{ error: string } | null> => {
        await lockEmployeeOutOffice(client, user.id);
        if (!(await lockOwnPendingRequest(client, requestId, user.id))) {
          return { error: "Chỉ có thể hủy đơn đang chờ duyệt của chính bạn." };
        }
        await deleteRequest(client, requestId);
        return null;
      },
    );
    if (failure) return failure;
  } catch (error) {
    console.error("[Cancel Out Office Request Error]", error);
    return { error: "Không thể hủy đơn ra ngoài lúc này." };
  }

  revalidatePath("/out-office");
  revalidatePath(`/out-office/${requestId}`);
  revalidatePath("/approvals/out-office");
  revalidatePath("/");
  if (deletedRequest) {
    await settleNotifications(requestId, {
      teamLeads: notify("TEAM_LEADS_CANCELLED_BY_EMPLOYEE", "OUT_OFFICE", requestId, null, {
        request: deletedRequest,
      }),
    });
  }
  return { success: true };
}
