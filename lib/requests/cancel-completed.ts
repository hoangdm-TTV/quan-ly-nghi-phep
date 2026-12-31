import { z } from "zod";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { canCancelCompletedRequests } from "@/lib/auth/roles";
import type { SafeUser } from "@/lib/types/user";

export type CancellableRequestType = "LEAVE" | "OUT_OFFICE";

/** Trạng thái "đã hoàn tất" mà Kế toán được huỷ, theo từng loại đơn. */
const COMPLETED_STATUSES: Record<CancellableRequestType, string[]> = {
  LEAVE: ["COMPLETED", "WAITING_FOR_DOC"],
  OUT_OFFICE: ["COMPLETED"],
};

const TABLES: Record<CancellableRequestType, string> = {
  LEAVE: "leave_requests",
  OUT_OFFICE: "out_office_requests",
};

const cancelInputSchema = z.object({
  requestId: z.string().uuid("Mã đơn không hợp lệ."),
  cancelReason: z
    .string()
    .trim()
    .min(5, "Lý do huỷ cần ít nhất 5 ký tự.")
    .max(1000, "Lý do huỷ không được vượt quá 1000 ký tự."),
});

/** Đọc form hủy đơn (mã đơn, lý do), dùng chung cho mọi action hủy. */
export function parseCancelForm(
  formData: FormData,
): { error: string } | z.infer<typeof cancelInputSchema> {
  const parsed = cancelInputSchema.safeParse({
    requestId: formData.get("requestId"),
    cancelReason: formData.get("cancelReason"),
  });
  if (parsed.success) return parsed.data;
  return { error: parsed.error.issues[0]?.message || "Thông tin hủy đơn không hợp lệ." };
}

/** Kế toán có được huỷ đơn này không (dùng cho cả giao diện và server). */
export function canCancelCompletedRequest(
  user: Pick<SafeUser, "id" | "role" | "roles">,
  requestType: CancellableRequestType,
  request: { employee_id: string; status: string },
): boolean {
  return (
    canCancelCompletedRequests(user) &&
    user.id !== request.employee_id &&
    COMPLETED_STATUSES[requestType].includes(request.status)
  );
}

/**
 * Chuyển đơn đã hoàn tất sang CANCELLED và ghi lịch sử (ai huỷ, lý do).
 * Không xoá đơn để còn đối chiếu.
 */
export async function cancelCompletedRequest(
  user: SafeUser,
  requestType: CancellableRequestType,
  requestId: string,
  cancelReason: string,
): Promise<{ error?: string }> {
  if (!canCancelCompletedRequests(user)) {
    return { error: "Chỉ Kế toán mới có quyền huỷ đơn đã hoàn tất." };
  }
  const table = TABLES[requestType];
  try {
    return await withTransaction(async (client): Promise<{ error?: string }> => {
      const selected = await client.query<{ employee_id: string; status: string }>(
        `SELECT employee_id, status FROM ${table} WHERE id = $1 FOR UPDATE`,
        [requestId],
      );
      const current = selected.rows[0];
      if (!current) return { error: "Không tìm thấy đơn." };
      if (!canCancelCompletedRequest(user, requestType, current)) {
        return {
          error:
            user.id === current.employee_id
              ? "Bạn không thể tự huỷ đơn của chính mình."
              : "Chỉ huỷ được đơn đã hoàn tất.",
        };
      }
      await client.query(
        `UPDATE ${table} SET status = 'CANCELLED', updated_at = NOW() WHERE id = $1`,
        [requestId],
      );
      await client.query(
        `INSERT INTO request_change_history (request_type, request_id, actor_id, action, before_data, after_data)
         VALUES ($1, $2, $3, 'CANCELLED', $4::jsonb, $5::jsonb)`,
        [
          requestType,
          requestId,
          user.id,
          JSON.stringify({ status: current.status }),
          JSON.stringify({ status: "CANCELLED", cancel_reason: cancelReason }),
        ],
      );
      return {};
    });
  } catch (error) {
    console.error("[Cancel Completed Request Error]", error);
    return { error: "Không thể huỷ đơn lúc này. Vui lòng thử lại sau." };
  }
}

export type RequestCancellationInfo = {
  actor_name: string | null;
  created_at: Date;
  cancel_reason: string | null;
};

/** Thông tin lần huỷ gần nhất của đơn (để hiện khung "Đơn đã bị huỷ"). */
export async function getRequestCancellation(
  requestType: CancellableRequestType,
  requestId: string,
): Promise<RequestCancellationInfo | null> {
  const result = await query<RequestCancellationInfo>(
    `SELECT u.full_name AS actor_name, h.created_at,
            h.after_data->>'cancel_reason' AS cancel_reason
       FROM request_change_history h
       LEFT JOIN users u ON u.id = h.actor_id
      WHERE h.request_type = $1 AND h.request_id = $2 AND h.action = 'CANCELLED'
      ORDER BY h.created_at DESC
      LIMIT 1`,
    [requestType, requestId],
  );
  return result.rows[0] || null;
}
