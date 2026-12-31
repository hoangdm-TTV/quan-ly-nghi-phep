import type { Pool, PoolClient } from "pg";
import { pool, query } from "../pool";
import { SafeUser, UserWithPassword } from "@/lib/types/user";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { sessionIdCandidates } from "@/lib/auth/session-token";
import { isUuid } from "@/lib/validation/uuid";

export interface ScopedUserOption {
  id: string;
  full_name: string;
  role: string;
}

export interface ScopedFilterOptions {
  departments: Array<{ id: string; name: string }>;
  teams: Array<{ id: string; name: string; department_id: string | null }>;
}

/**
 * Lấy danh sách nhân viên trong phạm vi quyền của người dùng (trừ chính họ).
 * Dùng cho dropdown lọc theo nhân viên trong trang danh sách đơn.
 */
export async function getUsersInScope(
  user: SafeUser,
  departmentId?: string,
  teamId?: string,
): Promise<ScopedUserOption[]> {
  const scope = buildReportDataScope(user, "u");
  const params: unknown[] = [...scope.params];
  const conditions = [scope.whereSql];
  if (isUuid(departmentId)) {
    params.push(departmentId);
    conditions.push(`u.department_id = $${params.length}::uuid`);
  }
  if (isUuid(teamId)) {
    params.push(teamId);
    conditions.push(`u.team_id = $${params.length}::uuid`);
  }
  const sql = `
    SELECT u.id, u.full_name, u.role
    FROM users u
    WHERE ${conditions.join(" AND ")}
      AND u.id != $${params.length + 1}
      AND u.is_active = true
    ORDER BY u.full_name ASC
  `;
  params.push(user.id);
  const res = await query<ScopedUserOption>(sql, params);
  return res.rows;
}

/** Lấy các phòng ban/team thực tế có nhân sự trong phạm vi được xem. */
export async function getFilterOptionsInScope(
  user: SafeUser,
  departmentId?: string,
): Promise<ScopedFilterOptions> {
  const scope = buildReportDataScope(user, "u");
  const baseParams: unknown[] = [...scope.params];
  const conditions = [scope.whereSql];
  if (isUuid(departmentId)) {
    baseParams.push(departmentId);
    conditions.push(`u.department_id = $${baseParams.length}::uuid`);
  }
  const [departments, teams] = await Promise.all([
    query<{ id: string; name: string }>(
      `SELECT DISTINCT d.id, d.name
         FROM users u
         JOIN departments d ON d.id = u.department_id
        WHERE ${scope.whereSql}
        ORDER BY d.name`,
      [...scope.params],
    ),
    query<{ id: string; name: string; department_id: string | null }>(
      `SELECT DISTINCT t.id, t.name, t.department_id
         FROM users u
         JOIN teams t ON t.id = u.team_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY t.name`,
      baseParams,
    ),
  ]);
  return { departments: departments.rows, teams: teams.rows };
}

/** Các lựa chọn của bộ lọc danh sách đơn theo phạm vi: nhân viên, phòng ban, team. */
export async function getRequestListScopeOptions(user: SafeUser, departmentId?: string, teamId?: string) {
  const [users, { departments, teams }] = await Promise.all([
    getUsersInScope(user, departmentId, teamId),
    getFilterOptionsInScope(user, departmentId),
  ]);
  return { users, departments, teams };
}

/**
 * Tìm người dùng bằng tên đăng nhập tùy chọn hoặc email đầy đủ.
 * Email trong DB luôn được giữ nguyên để liên hệ/thông báo.
 * Chỉ dùng trong auth; không gửi password_hash ra client.
 */
export async function getUserByLogin(
  identifier: string,
): Promise<UserWithPassword | null> {
  const sql = `
    SELECT id, email, login_username, full_name, role, roles, position, department_id, team_id, manager_id, password_hash, is_active, employment_status, created_at, updated_at
    FROM users
    WHERE LOWER(email) = LOWER($1)
       OR LOWER(BTRIM(login_username)) = LOWER(BTRIM($1))
    LIMIT 2
  `;
  const result = await query<UserWithPassword>(sql, [identifier.trim()]);
  const exactEmailMatch = result.rows.find(
    (row) => row.email.toLowerCase() === identifier.trim().toLowerCase(),
  );
  if (exactEmailMatch) return exactEmailMatch;
  return result.rows.length === 1 ? result.rows[0] : null;
}

/** Cột + JOIN của SafeUser (đã loại bỏ password_hash), dùng chung cho các hàm bên dưới. */
const SAFE_USER_SELECT = `
    SELECT
      u.id,
      u.email,
      u.full_name,
      u.role,
      u.roles,
      u.position,
      u.department_id,
      d.name AS department_name,
      u.team_id,
      t.name AS team_name,
      COALESCE(lt.ids, ARRAY[]::text[]) AS led_team_ids,
      COALESCE(lt.names, ARRAY[]::text[]) AS led_team_names,
      u.manager_id,
      u.is_active,
      u.employment_status
    FROM users u
    LEFT JOIN departments d ON u.department_id = d.id
    LEFT JOIN teams t ON u.team_id = t.id
    LEFT JOIN LATERAL (
      SELECT array_agg(tm.id::text ORDER BY tm.name) AS ids,
             array_agg(tm.name::text ORDER BY tm.name) AS names
        FROM team_leads tl JOIN teams tm ON tm.id = tl.team_id
       WHERE tl.user_id = u.id
    ) lt ON TRUE`;

/**
 * Lấy thông tin người dùng an toàn theo ID (đã loại bỏ password_hash)
 * Kèm theo tên phòng ban (department_name) và tên nhóm (team_name).
 * Trong transaction phải truyền `client` vào `db`.
 */
export async function getSafeUserById(
  id: string,
  db: Pool | PoolClient = pool,
): Promise<SafeUser | null> {
  const result = await query<SafeUser>(
    `${SAFE_USER_SELECT}
    WHERE u.id = $1
    LIMIT 1`,
    [id],
    db,
  );
  return result.rows[0] || null;
}

/**
 * Lấy người dùng theo session còn hạn trong 1 query (thay cho getSession rồi
 * getSafeUserById nối tiếp) — chạy ở mọi trang và API nên cần nhanh.
 */
export async function getSafeUserBySessionId(
  sessionId: string,
): Promise<SafeUser | null> {
  const result = await query<SafeUser>(
    `${SAFE_USER_SELECT}
    JOIN sessions s ON s.user_id = u.id
    WHERE s.id = ANY($1::text[]) AND s.expires_at > NOW()
    LIMIT 1`,
    [sessionIdCandidates(sessionId)],
  );
  return result.rows[0] || null;
}

/** Kiểm tra phòng ban có Trưởng phòng đang hoạt động hay chưa. Trong transaction phải truyền `client`. */
export async function hasActiveManagerForDepartment(
  departmentId: string | null,
  db: Pool | PoolClient = pool,
): Promise<boolean> {
  if (!departmentId) return false;

  const result = await query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1
       FROM users
       WHERE department_id = $1
         AND 'MANAGER' = ANY(roles)
         AND is_active = true
     ) AS exists`,
    [departmentId],
    db,
  );

  return Boolean(result.rows[0]?.exists);
}
