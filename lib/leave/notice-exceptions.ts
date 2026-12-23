import { query } from "@/lib/db/pool";

export async function getAvailableLeaveNoticeExceptionDates(
  employeeId: string,
): Promise<string[]> {
  const result = await query<{ leave_start_date: string }>(
    `SELECT leave_start_date::text AS leave_start_date
       FROM leave_notice_exceptions
      WHERE employee_id = $1
        AND used_at IS NULL
        AND expires_at > NOW()
      ORDER BY leave_start_date`,
    [employeeId],
  );
  return result.rows.map((row) => row.leave_start_date);
}

export async function getLeaveNoticeExceptionManagerData() {
  const [employees, grants] = await Promise.all([
    query<{ id: string; full_name: string; employee_code: string | null }>(
      `SELECT id, full_name, employee_code
         FROM users
        WHERE is_active = TRUE
          AND employment_status = 'ACTIVE'
          -- Xét cả vai trò phụ (roles[]), không chỉ vai trò chính.
          AND role NOT IN ('ADMIN', 'DIRECTOR')
          AND NOT (roles && ARRAY['ADMIN', 'DIRECTOR']::varchar[])
        ORDER BY full_name`,
    ),
    query<{
      id: string;
      employee_name: string;
      employee_code: string | null;
      leave_start_date: string;
      reason: string | null;
      granted_by_name: string;
      created_at: Date;
      expires_at: Date;
    }>(
      `SELECT e.id, u.full_name AS employee_name, u.employee_code,
              e.leave_start_date::text AS leave_start_date, e.reason,
              d.full_name AS granted_by_name, e.created_at, e.expires_at
         FROM leave_notice_exceptions e
         JOIN users u ON u.id = e.employee_id
         JOIN users d ON d.id = e.granted_by
        WHERE e.used_at IS NULL
          AND e.expires_at > NOW()
        ORDER BY e.leave_start_date, u.full_name`,
    ),
  ]);
  return { employees: employees.rows, grants: grants.rows };
}
