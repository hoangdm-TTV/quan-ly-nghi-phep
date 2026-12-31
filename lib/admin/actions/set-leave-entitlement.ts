"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db/pool";
import { requireHrAdmin } from "../action-helpers";
import type { AdminActionState } from "../action-state";

const entitlementSchema = z.object({
  userId: z.string().uuid(),
  year: z.coerce.number().int().min(2000).max(2200),
  days: z.coerce.number().min(0).max(366),
});
export async function setLeaveEntitlementAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireHrAdmin();
  const parsed = entitlementSchema.safeParse({
    userId: formData.get("userId"),
    year: formData.get("year"),
    days: formData.get("days"),
  });
  if (!parsed.success)
    return { error: "Thông tin hạn mức nghỉ phép không hợp lệ." };
  try {
    await pool.query(
      `INSERT INTO leave_entitlements (user_id, leave_year, entitled_days, updated_by)
       VALUES ($1, $2, $3, $4)
       ON CONFLICT (user_id, leave_year) DO UPDATE
         SET entitled_days = EXCLUDED.entitled_days, updated_by = EXCLUDED.updated_by, updated_at = NOW()`,
      [parsed.data.userId, parsed.data.year, parsed.data.days, actor.id],
    );
    revalidatePath("/admin/hr");
    revalidatePath("/profile");
    revalidatePath("/");
    return { success: "Đã cập nhật hạn mức nghỉ phép." };
  } catch {
    return { error: "Không thể cập nhật hạn mức lúc này." };
  }
}
