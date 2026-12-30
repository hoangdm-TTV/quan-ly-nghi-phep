import { buildReportDataScope } from "@/lib/auth/data-scope";
import { query } from "@/lib/db/pool";
import type { SafeUser } from "@/lib/types/user";
import { pageOf, type PageRequest } from "@/lib/pagination";
import {
  buildEmployeeFilterConditions,
  DISTINCT_POSITIONS_SQL,
  type EmployeeFilterInput,
} from "@/lib/employees/filters";

export interface EmployeeDirectoryRow {
  id: string;
  employee_code: string | null;
  full_name: string;
  email: string;
  role: string;
  position: string | null;
  department_name: string | null;
  team_name: string | null;
  manager_name: string | null;
  employment_status: "ACTIVE" | "SUSPENDED" | "TERMINATED";
  is_active: boolean;
}

export interface EmployeeDirectoryDepartment {
  id: string;
  name: string;
}

export interface EmployeeDirectoryTeam extends EmployeeDirectoryDepartment {
  department_id: string | null;
}

export async function getEmployeeDirectory(
  user: SafeUser,
  filters: EmployeeFilterInput & {
    missingEntitlementYear?: number;
    page: PageRequest;
  },
) {
  const scope = buildReportDataScope(user, "u");
  const values: unknown[] = [...scope.params];
  const conditions = [
    scope.whereSql,
    ...buildEmployeeFilterConditions(filters, values),
  ];
  if (
    Number.isInteger(filters.missingEntitlementYear) &&
    filters.missingEntitlementYear! >= 2000 &&
    filters.missingEntitlementYear! <= 2200
  ) {
    values.push(filters.missingEntitlementYear);
    conditions.push(
      `u.is_active = TRUE AND u.employment_status = 'ACTIVE' AND NOT EXISTS (SELECT 1 FROM leave_entitlements e WHERE e.user_id = u.id AND e.leave_year = $${values.length})`,
    );
  }

  const where = `WHERE ${conditions.join(" AND ")}`;
  const optionValues = [...scope.params];
  const optionWhere = `WHERE ${scope.whereSql}`;
  const countResult = await query<{ total: number }>(
    `SELECT COUNT(*)::int AS total FROM users u ${where}`,
    values,
  );
  const { controls, rowLimit } = pageOf(filters.page, countResult.rows[0].total);
  const [usersResult, departmentsResult, teamsResult, positionsResult] = await Promise.all([
    query<EmployeeDirectoryRow>(
      `SELECT u.id, u.employee_code, u.full_name, u.email, u.role, u.position,
              d.name AS department_name, t.name AS team_name, m.full_name AS manager_name,
              u.employment_status, u.is_active
         FROM users u
         LEFT JOIN departments d ON d.id = u.department_id
         LEFT JOIN teams t ON t.id = u.team_id
         LEFT JOIN users m ON m.id = u.manager_id
         ${where}
        ORDER BY CASE u.employment_status WHEN 'ACTIVE' THEN 0 WHEN 'SUSPENDED' THEN 1 ELSE 2 END,
                 u.full_name ASC, u.id
        LIMIT $${values.length + 1} OFFSET $${values.length + 2}`,
      [...values, rowLimit.limit, rowLimit.offset],
    ),
    query<EmployeeDirectoryDepartment>(
      `SELECT DISTINCT d.id, d.name FROM users u JOIN departments d ON d.id = u.department_id ${optionWhere} ORDER BY d.name`,
      optionValues,
    ),
    query<EmployeeDirectoryTeam>(
      `SELECT DISTINCT t.id, t.name, t.department_id FROM users u JOIN teams t ON t.id = u.team_id ${optionWhere} ORDER BY t.name`,
      optionValues,
    ),
    query<{ position: string }>(DISTINCT_POSITIONS_SQL(optionWhere), optionValues),
  ]);

  return {
    employees: usersResult.rows,
    ...controls,
    departments: departmentsResult.rows,
    teams: teamsResult.rows,
    positions: positionsResult.rows.map((row) => row.position),
  };
}
