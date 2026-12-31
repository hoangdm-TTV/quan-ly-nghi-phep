/** Ghi hồ sơ nhân viên; mọi hàm chạy trong transaction đang mở của người gọi (`client`). */
import type { PoolClient } from "pg";
import { clearLoginRateLimit } from "@/lib/auth/login-rate-limit";
import { hashPassword } from "@/lib/auth/password";
import type { EmployeeInput } from "./employee-rules";

export type EmployeeWrite = {
  actorId: string;
  data: EmployeeInput;
  /** Tên đăng nhập đã đưa về chữ thường; null khi bỏ trống. */
  loginUsername: string | null;
  ledTeamIds: string[];
};

/** Ghi lại toàn bộ team phụ trách của Trưởng nhóm. */
async function syncTeamLeads(
  client: PoolClient,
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

/** Team phải thuộc phòng ban đã chọn, quản lý trực tiếp phải đang hoạt động; null khi hợp lệ. */
export async function employeePlacementError(
  client: PoolClient,
  data: EmployeeInput,
): Promise<string | null> {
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
      return "Team đã chọn không thuộc phòng ban này.";
    }
  }
  if (data.managerId) {
    const manager = await client.query<{ is_active: boolean }>(
      "SELECT is_active FROM users WHERE id = $1",
      [data.managerId],
    );
    if (!manager.rows[0]?.is_active) {
      return "Quản lý trực tiếp không tồn tại hoặc đã bị khóa.";
    }
  }
  return null;
}

export async function updateEmployee(
  client: PoolClient,
  employeeId: string,
  { actorId, data, loginUsername, ledTeamIds }: EmployeeWrite,
) {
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
      actorId,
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
}

export async function insertEmployee(
  client: PoolClient,
  { actorId, data, loginUsername, ledTeamIds }: EmployeeWrite,
) {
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
      actorId,
      "CREATE_EMPLOYEE",
      "USER",
      inserted.rows[0]?.id,
      JSON.stringify({ ...data, password: undefined }),
    ],
  );
}
