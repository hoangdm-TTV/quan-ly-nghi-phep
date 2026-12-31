"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db/pool";
import { nameSchema, requireHrAdmin } from "../action-helpers";
import type { AdminActionState } from "../action-state";

export async function createDepartmentAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireHrAdmin();
  const parsed = nameSchema.safeParse({ name: formData.get("name") });
  if (!parsed.success)
    return { error: "Tên phòng ban cần từ 2 đến 255 ký tự." };
  try {
    await pool.query("INSERT INTO departments (name) VALUES ($1)", [
      parsed.data.name,
    ]);
    revalidatePath("/admin/hr");
    return { success: "Đã thêm phòng ban." };
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return { error: "Tên phòng ban đã tồn tại." };
    return { error: "Không thể thêm phòng ban lúc này." };
  }
}

const namedIdSchema = nameSchema.extend({ id: z.string().uuid() });
export async function updateDepartmentAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireHrAdmin();
  const parsed = namedIdSchema.safeParse({
    id: formData.get("id"),
    name: formData.get("name"),
  });
  if (!parsed.success) return { error: "Thông tin phòng ban không hợp lệ." };
  try {
    const result = await pool.query(
      "UPDATE departments SET name = $1 WHERE id = $2",
      [parsed.data.name, parsed.data.id],
    );
    if (!result.rowCount) return { error: "Không tìm thấy phòng ban." };
    revalidatePath("/admin/hr");
    return { success: "Đã cập nhật phòng ban." };
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return { error: "Tên phòng ban đã tồn tại." };
    return { error: "Không thể cập nhật phòng ban lúc này." };
  }
}

export async function deleteDepartmentAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  await requireHrAdmin();
  const id = z.string().uuid().safeParse(formData.get("id"));
  if (!id.success) return { error: "Mã phòng ban không hợp lệ." };
  try {
    const usage = await pool.query<{ used: boolean }>(
      `SELECT EXISTS(SELECT 1 FROM users WHERE department_id=$1) OR EXISTS(SELECT 1 FROM teams WHERE department_id=$1) AS used`,
      [id.data],
    );
    if (usage.rows[0]?.used)
      return { error: "Chuyển nhân sự và team ra khỏi phòng ban trước khi xóa." };
    await pool.query("DELETE FROM departments WHERE id = $1", [id.data]);
  } catch (error) {
    console.error("[HR Delete Department Error]", error);
    return { error: "Không thể xóa phòng ban lúc này. Vui lòng thử lại sau." };
  }
  revalidatePath("/admin/hr");
  return { success: "Đã xóa phòng ban." };
}
