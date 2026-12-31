"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { withTransaction } from "@/lib/db/transaction";
import { requireHrAdmin } from "../action-helpers";
import type { AdminActionState } from "../action-state";

export async function deleteEmployeeAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireHrAdmin();
  const parsed = z.string().uuid().safeParse(formData.get("id"));
  if (!parsed.success) return { error: "Mã nhân viên không hợp lệ." };
  if (parsed.data === actor.id)
    return { error: "Không thể xóa tài khoản đang đăng nhập." };
  try {
    const failure = await withTransaction(async (client): Promise<{ error: string } | null> => {
      const target = await client.query(
        "SELECT id FROM users WHERE id = $1 FOR UPDATE",
        [parsed.data],
      );
      if (!target.rowCount) {
        return { error: "Không tìm thấy nhân viên." };
      }
      const references = await client.query<{ linked: boolean }>(
        `SELECT EXISTS (SELECT 1 FROM leave_requests WHERE employee_id = $1 OR approver_id = $1)
             OR EXISTS (SELECT 1 FROM out_office_requests WHERE employee_id = $1 OR approver_id = $1)
             OR EXISTS (SELECT 1 FROM approval_history WHERE approver_id = $1)
             OR EXISTS (SELECT 1 FROM request_change_history WHERE actor_id = $1)
             OR EXISTS (SELECT 1 FROM leave_entitlements WHERE user_id = $1 OR updated_by = $1)
             OR EXISTS (SELECT 1 FROM users WHERE manager_id = $1) AS linked`,
        [parsed.data],
      );
      if (references.rows[0]?.linked) {
        return {
          error:
            "Nhân viên đã có đơn, lịch sử hoặc nhân sự trực thuộc. Hãy khóa tài khoản để giữ dữ liệu.",
        };
      }
      await client.query("DELETE FROM users WHERE id = $1", [parsed.data]);
      return null;
    });
    if (failure) return failure;
    revalidatePath("/admin/hr");
    return { success: "Đã xóa nhân viên." };
  } catch (error) {
    // Khoá ngoại chặn xoá: RESTRICT trả 23001 từ PostgreSQL 18, các trường hợp khác trả 23503.
    const code = (error as { code?: string }).code;
    if (code === "23503" || code === "23001")
      return {
        error:
          "Nhân viên đã có đơn hoặc dữ liệu liên quan. Hãy khóa tài khoản để giữ lịch sử thay vì xóa.",
      };
    return { error: "Không thể xóa nhân viên lúc này." };
  }
}
