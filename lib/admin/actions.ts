"use server";

import { z } from "zod";
import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/permissions";
import { pool } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import { hashPassword } from "@/lib/auth/password";
import { clearLoginRateLimit } from "@/lib/auth/login-rate-limit";
import { canManageHr, PRIMARY_ADMIN_EMAIL } from "@/lib/auth/admin-account";
import { isUuid } from "@/lib/validation/uuid";

export type AdminActionState = { success?: string; error?: string };

function isUuidOrEmpty(value: string) {
  return value === "" || isUuid(value);
}

const userRoleSchema = z.enum([
  "STAFF",
  "TEAM_LEAD",
  "MANAGER",
  "ACCOUNTANT",
  "ADMIN",
  "DIRECTOR",
  "SECURITY",
]);
const userRolesSchema = z
  .array(userRoleSchema)
  .min(1, "Chọn ít nhất một vai trò.")
  .refine((roles) => new Set(roles).size === roles.length);

const employeeSchema = z.object({
  id: z.string().uuid().optional(),
  employeeCode: z.string().trim().max(50).optional(),
  loginUsername: z.string().trim().max(100).optional(),
  fullName: z.string().trim().min(2).max(255),
  email: z.string().trim().email().max(255),
  role: userRoleSchema,
  roles: userRolesSchema,
  position: z.string().trim().max(150).optional(),
  overtimeCapMinutes: z.coerce
    .number()
    .int("Mức tăng ca không hợp lệ.")
    .min(0, "Mức tăng ca không hợp lệ.")
    .max(600, "Mức tăng ca tối đa 10 giờ."),
  departmentId: z.string().refine(isUuidOrEmpty),
  teamId: z.string().refine(isUuidOrEmpty),
  managerId: z.string().refine(isUuidOrEmpty),
  ledTeamIds: z.array(z.string().uuid("Team phụ trách không hợp lệ.")).max(100),
  employmentStatus: z.enum(["ACTIVE", "SUSPENDED", "TERMINATED"]),
  isActive: z.enum(["true", "false"]),
  password: z.string().optional(),
});

/** Ghi lại toàn bộ team phụ trách của Trưởng nhóm (gọi trong transaction đang mở). */
async function syncTeamLeads(
  client: { query: (text: string, params?: unknown[]) => Promise<unknown> },
  userId: string,
  teamIds: string[],
) {
  await client.query("DELETE FROM team_leads WHERE user_id = $1", [userId]);
  if (teamIds.length)
    await client.query(
      "INSERT INTO team_leads (user_id, team_id) SELECT $1, unnest($2::uuid[])",
      [userId, teamIds],
    );
}

async function requireHrAdmin() {
  const user = await requireAuth();
  if (!canManageHr(user)) throw new Error("Không có quyền quản trị nhân sự.");
  return user;
}

export async function saveEmployeeAction(
  _previous: AdminActionState,
  formData: FormData,
): Promise<AdminActionState> {
  const actor = await requireHrAdmin();
  const parsed = employeeSchema.safeParse({
    id: formData.get("id") || undefined,
    employeeCode: formData.get("employeeCode") || undefined,
    loginUsername: formData.get("loginUsername") || undefined,
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    role: formData.get("role"),
    roles: formData.getAll("roles"),
    position: formData.get("position") || undefined,
    overtimeCapMinutes: formData.get("overtimeCapMinutes") || 60,
    departmentId: formData.get("departmentId") || "",
    teamId: formData.get("teamId") || "",
    managerId: formData.get("managerId") || "",
    ledTeamIds: formData.getAll("ledTeamIds"),
    employmentStatus: formData.get("employmentStatus") || "ACTIVE",
    isActive: formData.get("isActive"),
    password: formData.get("password") || "",
  });
  if (!parsed.success)
    return {
      error:
        parsed.error.issues[0]?.message || "Thông tin nhân sự không hợp lệ.",
    };
  const data = parsed.data;
  const employeeId = data.id || undefined;
  if (!data.roles.includes(data.role)) {
    return { error: "Vai trò chính phải nằm trong danh sách vai trò được cấp." };
  }
  if (
    data.loginUsername &&
    !/^[A-Za-z0-9._-]+$/.test(data.loginUsername)
  ) {
    return {
      error:
        "Tên tài khoản chỉ được dùng chữ cái, số, dấu chấm, gạch ngang hoặc gạch dưới.",
    };
  }
  const loginUsername = data.loginUsername
    ? data.loginUsername.toLowerCase()
    : null;
  if (
    data.roles.includes("ADMIN") &&
    data.email.trim() !== PRIMARY_ADMIN_EMAIL
  )
    return {
      error:
        "Chỉ tài khoản quản trị hệ thống được chỉ định mới có vai trò ADMIN.",
    };
  if (
    !employeeId &&
    (!data.password ||
      data.password.length < 8 ||
      Buffer.byteLength(data.password, "utf8") > 72)
  ) {
    return { error: "Tài khoản mới cần mật khẩu từ 8 ký tự, tối đa 72 byte." };
  }
  if (
    employeeId &&
    data.password &&
    (data.password.length < 8 || Buffer.byteLength(data.password, "utf8") > 72)
  ) {
    return { error: "Mật khẩu mới cần từ 8 ký tự và tối đa 72 byte." };
  }
  if (
    employeeId &&
    employeeId === actor.id &&
    (data.isActive !== "true" || data.employmentStatus !== "ACTIVE")
  ) {
    return { error: "Không thể tự khóa tài khoản đang đăng nhập." };
  }
  if (
    employeeId === actor.id &&
    (data.role !== actor.role ||
      data.roles.length !== actor.roles.length ||
      data.roles.some((role) => !actor.roles.includes(role)))
  ) {
    return { error: "Không thể tự thay đổi vai trò tài khoản đang đăng nhập." };
  }
  if (employeeId === actor.id && data.email.trim() !== PRIMARY_ADMIN_EMAIL)
    return { error: "Không thể đổi email tài khoản quản trị hệ thống." };
  if (employeeId && employeeId === actor.id && data.password) {
    return {
      error: "Hãy đổi mật khẩu của chính bạn trong trang Hồ sơ tài khoản.",
    };
  }
  try {
    if (employeeId) {
      const current = await pool.query<{
        role: string;
        roles: string[];
        employment_status: string;
      }>("SELECT role, roles, employment_status FROM users WHERE id = $1", [employeeId]);
      if (
        current.rows[0]?.role === "DIRECTOR" &&
        data.role !== "DIRECTOR"
      )
        return {
          error: "Không thể đổi vai trò chính của Giám đốc từ trang quản trị nhân sự.",
        };
      const currentRoles = current.rows[0]?.roles || [];
      if (
        currentRoles.includes("DIRECTOR") &&
        !data.roles.includes("DIRECTOR")
      )
        return {
          error: "Không thể đổi vai trò Giám đốc từ trang quản trị nhân sự.",
        };
      if (
        data.roles.includes("DIRECTOR") &&
        !currentRoles.includes("DIRECTOR")
      )
        return {
          error: "Không thể cấp vai trò Giám đốc từ trang quản trị nhân sự.",
        };
    } else if (data.roles.includes("DIRECTOR")) {
      return {
        error: "Không thể cấp vai trò Giám đốc từ trang quản trị nhân sự.",
      };
    }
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
      if (data.teamId) {
        const team = await client.query<{ department_id: string | null }>(
          "SELECT department_id FROM teams WHERE id = $1",
          [data.teamId],
        );
        if (
          !team.rows[0] ||
          (team.rows[0].department_id &&
            team.rows[0].department_id !== (data.departmentId || null))
        ) {
          return { error: "Team đã chọn không thuộc phòng ban này." };
        }
      }
      if (data.managerId) {
        const manager = await client.query<{ is_active: boolean }>(
          "SELECT is_active FROM users WHERE id = $1",
          [data.managerId],
        );
        if (!manager.rows[0]?.is_active) {
          return { error: "Quản lý trực tiếp không tồn tại hoặc đã bị khóa." };
        }
      }
      if (employeeId) {
        const passwordHash = data.password
          ? await hashPassword(data.password)
          : null;
        const before = await client.query(
          `SELECT employee_code, login_username, full_name, email, role, roles, position, overtime_cap_minutes, department_id, team_id, manager_id, is_active, employment_status,
                  COALESCE((SELECT array_agg(team_id) FROM team_leads WHERE user_id = users.id), ARRAY[]::uuid[]) AS led_team_ids
             FROM users WHERE id = $1 FOR UPDATE`,
          [employeeId],
        );
        await client.query(
          `UPDATE users SET employee_code = $1, login_username = $2, full_name = $3, email = $4, role = $5,
                  position = $6, department_id = $7, team_id = $8, manager_id = $9,
                  is_active = $10, employment_status = $11, password_hash = COALESCE($12, password_hash),
                  overtime_cap_minutes = $14, roles = $15, updated_at = NOW()
            WHERE id = $13`,
          [
            data.employeeCode || null,
            loginUsername,
            data.fullName,
            data.email.toLowerCase(),
            data.role,
            data.position || null,
            data.departmentId || null,
            data.teamId || null,
            data.managerId || null,
            data.employmentStatus === "ACTIVE",
            data.employmentStatus,
            passwordHash,
            employeeId,
            data.overtimeCapMinutes,
            data.roles,
          ],
        );
        await syncTeamLeads(client, employeeId, ledTeamIds);
        await client.query(
          "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data) VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)",
          [
            actor.id,
            "UPDATE_EMPLOYEE",
            "USER",
            employeeId,
            JSON.stringify(before.rows[0] || null),
            JSON.stringify({ ...data, password: undefined }),
          ],
        );
        if (passwordHash) {
          await clearLoginRateLimit(client, loginUsername);
        }
        if (data.employmentStatus !== "ACTIVE" || passwordHash) {
          await client.query("DELETE FROM sessions WHERE user_id = $1", [
            employeeId,
          ]);
        }
      } else {
        const inserted = await client.query<{ id: string }>(
          `INSERT INTO users (employee_code, login_username, full_name, email, role, position, department_id, team_id, manager_id, is_active, employment_status, password_hash, overtime_cap_minutes, roles)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING id`,
          [
            data.employeeCode || null,
            loginUsername,
            data.fullName,
            data.email.toLowerCase(),
            data.role,
            data.position || null,
            data.departmentId || null,
            data.teamId || null,
            data.managerId || null,
            data.employmentStatus === "ACTIVE",
            data.employmentStatus,
            await hashPassword(data.password!),
            data.overtimeCapMinutes,
            data.roles,
          ],
        );
        if (inserted.rows[0]?.id)
          await syncTeamLeads(client, inserted.rows[0].id, ledTeamIds);
        await client.query(
          "INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, after_data) VALUES ($1, $2, $3, $4, $5::jsonb)",
          [
            actor.id,
            "CREATE_EMPLOYEE",
            "USER",
            inserted.rows[0]?.id,
            JSON.stringify({ ...data, password: undefined }),
          ],
        );
      }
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

const nameSchema = z.object({ name: z.string().trim().min(2).max(255) });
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
