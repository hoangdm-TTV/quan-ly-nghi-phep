/** Giá trị đặc biệt của bộ lọc nhân sự: "chưa phân / chưa cập nhật". */
export const UNASSIGNED_FILTER = "__UNASSIGNED__";

export const EMPLOYMENT_STATUSES = ["ACTIVE", "SUSPENDED", "TERMINATED"] as const;
export type EmploymentStatus = (typeof EMPLOYMENT_STATUSES)[number];

export interface EmployeeFilterInput {
  q?: string;
  departmentId?: string;
  teamId?: string;
  position?: string;
  unassignedOnly?: boolean;
  employmentStatus?: EmploymentStatus;
}

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Đọc tham số URL của bộ lọc nhân sự (dùng chung Danh bạ và Quản trị nhân sự).
 */
export function parseEmployeeFilters(params: {
  q?: string;
  departmentId?: string;
  teamId?: string;
  position?: string;
  unassignedOnly?: string;
  employmentStatus?: string;
}) {
  const status = params.employmentStatus || "";
  return {
    q: (params.q || "").trim().slice(0, 100),
    departmentId: params.departmentId || "",
    teamId: params.teamId || "",
    position: (params.position || "").trim().slice(0, 100),
    unassignedOnly:
      params.unassignedOnly === "true" || params.unassignedOnly === "1",
    employmentStatus: (EMPLOYMENT_STATUSES as readonly string[]).includes(status)
      ? (status as EmploymentStatus)
      : undefined,
  };
}

/**
 * Sinh điều kiện SQL cho bảng `users u` từ bộ lọc. Thêm tham số vào `values`
 * (đánh số tiếp theo độ dài hiện tại) và trả về danh sách điều kiện.
 */
export function buildEmployeeFilterConditions(
  filters: EmployeeFilterInput,
  values: unknown[],
) {
  const conditions: string[] = [];
  if (filters.unassignedOnly) {
    conditions.push("(u.department_id IS NULL OR u.team_id IS NULL)");
  }
  if (filters.departmentId === UNASSIGNED_FILTER) {
    conditions.push("u.department_id IS NULL");
  } else if (filters.departmentId && UUID_PATTERN.test(filters.departmentId)) {
    values.push(filters.departmentId);
    conditions.push(`u.department_id = $${values.length}::uuid`);
  }
  if (filters.teamId === UNASSIGNED_FILTER) {
    conditions.push("u.team_id IS NULL");
  } else if (filters.teamId && UUID_PATTERN.test(filters.teamId)) {
    values.push(filters.teamId);
    conditions.push(`u.team_id = $${values.length}::uuid`);
  }
  if (filters.position === UNASSIGNED_FILTER) {
    conditions.push("NULLIF(TRIM(u.position), '') IS NULL");
  } else if (filters.position) {
    values.push(filters.position);
    conditions.push(`u.position = $${values.length}`);
  }
  if (
    filters.employmentStatus &&
    (EMPLOYMENT_STATUSES as readonly string[]).includes(filters.employmentStatus)
  ) {
    values.push(filters.employmentStatus);
    conditions.push(`u.employment_status = $${values.length}`);
  }
  const search = filters.q?.trim().slice(0, 100);
  if (search) {
    values.push(`%${search.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
    const p = `$${values.length}`;
    conditions.push(
      `(u.full_name ILIKE ${p} OR u.email ILIKE ${p} OR COALESCE(u.employee_code, '') ILIKE ${p} OR COALESCE(u.login_username, '') ILIKE ${p} OR COALESCE(u.position, '') ILIKE ${p})`,
    );
  }
  return conditions;
}

/** SQL lấy danh sách chức vụ khác nhau của `users u` (kèm WHERE nếu có). */
export const DISTINCT_POSITIONS_SQL = (where: string) =>
  `SELECT DISTINCT u.position FROM users u ${where}${where ? " AND" : " WHERE"} NULLIF(TRIM(u.position), '') IS NOT NULL ORDER BY u.position`;
