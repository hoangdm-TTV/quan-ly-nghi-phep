"use server";

import { revalidatePath } from "next/cache";
import { pool } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { requireHrAdmin } from "../action-helpers";
import type { AdminActionState } from "../action-state";
import { directorRoleError, employeeInputError, parseEmployeeForm } from "../employee-rules";
import { employeePlacementError, insertEmployee, updateEmployee } from "../employee-store";

export async function saveEmployeeAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireHrAdmin();
  const parsed = parseEmployeeForm(formData);
  if (!parsed.success)
    return {
      error:
        parsed.error.issues[0]?.message || "Thông tin nhân sự không hợp lệ.",
    };
  const data = parsed.data;
  const employeeId = data.id || undefined;
  const inputError = employeeInputError(data, actor);
  if (inputError) return { error: inputError };
  const loginUsername = data.loginUsername?.toLowerCase() || null;

  try {
    const current = employeeId
      ? await pool.query<{ role: string; roles: string[] }>(
          "SELECT role, roles FROM users WHERE id = $1",
          [employeeId],
        )
      : undefined;
    const roleError = directorRoleError(data, current?.rows[0]);
    if (roleError) return { error: roleError };
    if (employeeId && data.managerId === employeeId)
      return {
        error: "Nhân viên không thể là quản lý trực tiếp của chính mình.",
      };
    if (loginUsername) {
      const duplicate = await pool.query<{ id: string }>(
        `SELECT id FROM users
          WHERE LOWER(BTRIM(login_username)) = $1
            AND id <> COALESCE($2::uuid, '00000000-0000-0000-0000-000000000000')
          LIMIT 1`,
        [loginUsername, employeeId || null],
      );
      if (duplicate.rows.length > 0) {
        return { error: "Tên tài khoản đăng nhập đã được sử dụng." };
      }
    }
  } catch (error) {
    console.error("[HR Save Employee Precheck Error]", error);
    return { error: "Không thể kiểm tra hồ sơ nhân viên lúc này. Vui lòng thử lại sau." };
  }

  // Chỉ lưu team phụ trách khi có vai trò TEAM_LEAD; bỏ vai trò thì xoá hết liên kết.
  const ledTeamIds = data.roles.includes("TEAM_LEAD")
    ? Array.from(new Set(data.ledTeamIds))
    : [];

  try {
    const failure = await withTransaction(async (client): Promise<{ error: string } | null> => {
      const placementError = await employeePlacementError(client, data);
      if (placementError) return { error: placementError };
      const write = { actorId: actor.id, data, loginUsername, ledTeamIds };
      if (employeeId) await updateEmployee(client, employeeId, write);
      else await insertEmployee(client, write);
      return null;
    });
    if (failure) return failure;
  } catch (error) {
    const code = (error as { code?: string }).code;
    console.error("[HR Save Employee Error]", { code });
    if (code === "23505")
      return {
        error:
          "Email, tên tài khoản đăng nhập hoặc mã nhân viên đã được sử dụng.",
      };
    if (code === "23503")
      return { error: "Team phụ trách không tồn tại hoặc đã bị xoá." };
    return { error: "Không thể lưu thông tin nhân sự lúc này." };
  }
  revalidatePath("/admin/hr");
  revalidatePath("/");
  return { success: "Đã lưu hồ sơ nhân sự." };
}
