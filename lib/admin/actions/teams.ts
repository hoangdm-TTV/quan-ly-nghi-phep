"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db/pool";
import { nameSchema, requireHrAdmin } from "../action-helpers";
import type { AdminActionState } from "../action-state";

const teamSchema = nameSchema.extend({ departmentId: z.string().uuid() });
export async function createTeamAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireHrAdmin();
  const parsed = teamSchema.safeParse({
    name: formData.get("name"),
    departmentId: formData.get("departmentId"),
  });
  if (!parsed.success)
    return { error: "Hãy nhập tên team và chọn phòng ban hợp lệ." };
  try {
    await pool.query(
      "INSERT INTO teams (name, department_id) VALUES ($1, $2)",
      [parsed.data.name, parsed.data.departmentId],
    );
    revalidatePath("/admin/hr");
    return { success: "Đã thêm team." };
  } catch {
    return { error: "Không thể thêm team lúc này." };
  }
}

const teamUpdateSchema = teamSchema.extend({ id: z.string().uuid() });
export async function updateTeamAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireHrAdmin();
  const parsed = teamUpdateSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
    departmentId: formData.get("departmentId"),
  });
  if (!parsed.success) return { error: "Thông tin team không hợp lệ." };
  try {
    const result = await pool.query(
      "UPDATE teams SET name=$1, department_id=$2 WHERE id=$3",
      [parsed.data.name, parsed.data.departmentId, parsed.data.id],
    );
    if (!result.rowCount) return { error: "Không tìm thấy team." };
    revalidatePath("/admin/hr");
    return { success: "Đã cập nhật team." };
  } catch {
    return { error: "Không thể cập nhật team lúc này." };
  }
}

export async function deleteTeamAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireHrAdmin();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Mã team không hợp lệ." };
  try {
    const usage = await pool.query<{ used: boolean }>(
      "SELECT EXISTS(SELECT 1 FROM users WHERE team_id=$1) AS used",
      [id.data],
    );
    if (usage.rows[0]?.used)
      return { error: "Chuyển nhân sự ra khỏi team trước khi xóa." };
    await pool.query("DELETE FROM teams WHERE id=$1", [id.data]);
  } catch (error) {
    console.error("[HR Delete Team Error]", error);
    return { error: "Không thể xóa team lúc này. Vui lòng thử lại sau." };
  }
  revalidatePath("/admin/hr");
  return { success: "Đã xóa team." };
}
