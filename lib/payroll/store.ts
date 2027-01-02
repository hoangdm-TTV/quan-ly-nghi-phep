import "server-only";
import type { PoolClient } from "pg";
import { query } from "@/lib/db/pool";
import { withTransaction } from "@/lib/db/transaction";
import type { PayrollRates, PayrollSettings, PartialSettings } from "./settings";
import type { Version } from "./versions";

/** Tên cột của từng khoản. Tên bảng và cột ghép vào SQL chỉ lấy từ các hằng ở đây. */
const SETTINGS_COLUMNS: Record<keyof PayrollSettings, string> = {
  baseSalary: "base_salary",
  responsibilityAllowance: "responsibility_allowance",
  travelPerDay: "travel_per_day",
  mealPerDay: "meal_per_day",
  overtimeMealPerDay: "overtime_meal_per_day",
  insuranceSalary: "insurance_salary",
};
const RATE_COLUMNS: Record<keyof PayrollRates, string> = {
  night: "night",
  overtime: "overtime",
  nightOvertime: "night_overtime",
  sunday: "sunday",
  sundayNight: "sunday_night",
  holiday: "holiday",
  holidayNight: "holiday_night",
  insurancePercent: "insurance_percent",
  unionPercent: "union_percent",
  diligenceBonus: "diligence_bonus",
};

interface Target {
  table: "payroll_settings" | "payroll_rates" | "payroll_position_settings" | "payroll_user_settings";
  key: "department_id" | "user_id";
  owner: "departments" | "users";
  columns: Record<string, string>;
  /** Mỗi chức vụ trong phòng một mức: khóa có thêm cột position. */
  hasPosition?: boolean;
  /** Khoản để trống được: theo mức rộng hơn. */
  isPartial?: boolean;
  /** Ghi vào audit_logs. */
  entity: string;
}
export type PayrollKind = "shared" | "rates" | "position" | "personal";

/** Chủ của một mức: phòng ban, chức vụ trong phòng (`position` đã chuẩn hóa) hoặc tài khoản. */
export interface PayrollOwner {
  kind: PayrollKind;
  id: string;
  position?: string;
}

const TARGETS: Record<PayrollKind, Target> = {
  shared: {
    table: "payroll_settings", key: "department_id", owner: "departments", columns: SETTINGS_COLUMNS, entity: "PAYROLL_SETTINGS",
  },
  rates: {
    table: "payroll_rates", key: "department_id", owner: "departments", columns: RATE_COLUMNS, entity: "PAYROLL_RATES",
  },
  position: {
    table: "payroll_position_settings", key: "department_id", owner: "departments", columns: SETTINGS_COLUMNS,
    hasPosition: true, isPartial: true, entity: "PAYROLL_POSITION_SETTINGS",
  },
  personal: {
    table: "payroll_user_settings", key: "user_id", owner: "users", columns: SETTINGS_COLUMNS, isPartial: true,
    entity: "PAYROLL_USER_SETTINGS",
  },
};

/** Dòng của bảng (bí danh `alias`) thành JSON; số thập phân cũng ra kiểu number. */
const jsonOf = (columns: Record<string, string>, alias: string) =>
  `json_build_object(${Object.entries(columns).map(([name, column]) => `'${name}', ${alias}.${column}`).join(", ")})`;

/** Mọi bản của một bảng, gộp thành mảng [{ from, values }], mới nhất trước. */
const versionsOf = (columns: Record<string, string>, alias: string) =>
  `json_agg(json_build_object('from', TO_CHAR(${alias}.effective_from, 'YYYY-MM'), 'values', ${jsonOf(columns, alias)})
            ORDER BY ${alias}.effective_from DESC)`;

export interface PayrollDepartment {
  id: string;
  name: string;
  /** Các bản mức lương chung, mới nhất trước; rỗng khi chưa nhập. */
  settings: Version<PayrollSettings>[];
  /** Các bản hệ số đã sửa, mới nhất trước; tháng chưa có bản nào thì dùng DEFAULT_RATES. */
  rates: Version<PayrollRates>[];
}

/** Mọi phòng ban kèm mức lương chung và hệ số. Nơi gọi phải kiểm tra quyền. */
export async function getPayrollDepartments(): Promise<PayrollDepartment[]> {
  const { rows } = await query<PayrollDepartment>(
    `SELECT d.id, d.name,
            COALESCE((SELECT ${versionsOf(SETTINGS_COLUMNS, "s")} FROM payroll_settings s WHERE s.department_id = d.id), '[]') AS settings,
            COALESCE((SELECT ${versionsOf(RATE_COLUMNS, "r")} FROM payroll_rates r WHERE r.department_id = d.id), '[]') AS rates
       FROM departments d
      ORDER BY d.name`,
  );
  return rows;
}

/** Các bản mức lương của từng chức vụ trong phòng, theo khóa chức vụ. Nơi gọi phải kiểm tra quyền. */
export async function getPositionSettings(departmentId: string): Promise<Map<string, Version<PartialSettings>[]>> {
  const { rows } = await query<{ position: string; versions: Version<PartialSettings>[] }>(
    `SELECT s.position, ${versionsOf(SETTINGS_COLUMNS, "s")} AS versions
       FROM payroll_position_settings s
      WHERE s.department_id = $1
      GROUP BY s.position`,
    [departmentId],
  );
  return new Map(rows.map((row) => [row.position, row.versions]));
}

/** Các bản mức riêng của những người trong phòng, theo id tài khoản. Nơi gọi phải kiểm tra quyền. */
export async function getPersonalSettings(departmentId: string): Promise<Map<string, Version<PartialSettings>[]>> {
  const { rows } = await query<{ user_id: string; versions: Version<PartialSettings>[] }>(
    `SELECT s.user_id, ${versionsOf(SETTINGS_COLUMNS, "s")} AS versions
       FROM payroll_user_settings s
       JOIN users u ON u.id = s.user_id
      WHERE u.department_id = $1
      GROUP BY s.user_id`,
    [departmentId],
  );
  return new Map(rows.map((row) => [row.user_id, row.versions]));
}

type Values = Record<string, number | null>;

/** Điều kiện chọn đúng một bản và tham số đi kèm: $1 id, $2 tháng, $3 chức vụ (nếu có). */
function keyOf(target: Target, { id, position }: PayrollOwner, from: string) {
  const ownerSql = `${target.key} = $1${target.hasPosition ? " AND position = $3" : ""}`;
  return {
    ownerSql,
    versionSql: `${ownerSql} AND effective_from = $2::date`,
    params: [id, `${from}-01`, ...(target.hasPosition ? [position] : [])],
  };
}

async function upsert(client: PoolClient, target: Target, owner: PayrollOwner, from: string, values: Values, actorId: string) {
  const { params } = keyOf(target, owner, from);
  const keys = [target.key, "effective_from", ...(target.hasPosition ? ["position"] : [])];
  const names = Object.keys(target.columns);
  const updated = ["updated_by", ...names.map((name) => target.columns[name])];
  const columns = [...keys, ...updated];
  await query(
    `INSERT INTO ${target.table} (${columns.join(", ")})
     VALUES (${columns.map((_, index) => `$${index + 1}`).join(", ")})
     ON CONFLICT (${keys.join(", ")}) DO UPDATE
       SET updated_at = NOW(), ${updated.map((column) => `${column} = EXCLUDED.${column}`).join(", ")}`,
    [...params, actorId, ...names.map((name) => values[name])],
    client,
  );
}

/** Khóa phòng ban hoặc tài khoản để hai người không cùng sửa. False nếu không có. */
async function lockOwner(client: PoolClient, target: Target, id: string): Promise<boolean> {
  const owner = await query(`SELECT id FROM ${target.owner} WHERE id = $1 FOR UPDATE`, [id], client);
  return owner.rows.length > 0;
}

async function readVersion(client: PoolClient, target: Target, owner: PayrollOwner, from: string) {
  const { versionSql, params } = keyOf(target, owner, from);
  const { rows } = await query<{ data: Values }>(
    `SELECT ${jsonOf(target.columns, "t")} AS data FROM ${target.table} t WHERE ${versionSql}`,
    params,
    client,
  );
  return rows[0]?.data ?? null;
}

async function removeVersion(client: PoolClient, target: Target, owner: PayrollOwner, from: string) {
  const { versionSql, params } = keyOf(target, owner, from);
  await query(`DELETE FROM ${target.table} WHERE ${versionSql}`, params, client);
}

async function writeAudit(
  client: PoolClient, action: "UPDATE" | "DELETE", target: Target, owner: PayrollOwner, from: string,
  before: Values | null, after: Values | null, actorId: string,
) {
  const extra = target.hasPosition ? { position: owner.position } : {};
  const dataOf = (values: Values | null) => JSON.stringify(values && { from, ...extra, ...values });
  await query(
    `INSERT INTO audit_logs (actor_id, action, entity_type, entity_id, before_data, after_data)
     VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb)`,
    [actorId, `${action}_${target.entity}`, target.entity, owner.id, dataOf(before), dataOf(after)],
    client,
  );
}

/**
 * Lưu bản áp dụng từ tháng `from`, đã có bản của tháng đó thì thay. Trả về tháng của bản kế tiếp (null: áp dụng trở
 * đi), hoặc "NOT_FOUND" nếu không có phòng ban, tài khoản này. Nơi gọi phải kiểm tra quyền.
 */
export async function savePayrollVersion(
  owner: PayrollOwner,
  from: string,
  values: Values,
  actorId: string,
): Promise<{ next: string | null } | "NOT_FOUND"> {
  const target = TARGETS[owner.kind];
  return withTransaction(async (client) => {
    if (!(await lockOwner(client, target, owner.id))) return "NOT_FOUND";
    const before = await readVersion(client, target, owner, from);
    const { ownerSql, params } = keyOf(target, owner, from);
    const { rows } = await query<{ earlier: boolean; next: string | null }>(
      `SELECT COALESCE(BOOL_OR(effective_from < $2::date), FALSE) AS earlier,
              TO_CHAR(MIN(effective_from) FILTER (WHERE effective_from > $2::date), 'YYYY-MM') AS next
         FROM ${target.table} WHERE ${ownerSql}`,
      params,
      client,
    );
    // Để trống hết là quay về mức rộng hơn: chỉ cần ghi lại khi trước đó đang có mức.
    const isBlank = target.isPartial && Object.values(values).every((value) => value === null);
    if (isBlank && !rows[0].earlier) await removeVersion(client, target, owner, from);
    else await upsert(client, target, owner, from, values, actorId);
    await writeAudit(client, "UPDATE", target, owner, from, before, values, actorId);
    return { next: rows[0].next };
  });
}

/** Xóa bản áp dụng từ tháng `from`; các tháng đó theo bản trước. False nếu không còn bản này. Nơi gọi phải kiểm tra quyền. */
export async function deletePayrollVersion(owner: PayrollOwner, from: string, actorId: string): Promise<boolean> {
  const target = TARGETS[owner.kind];
  return withTransaction(async (client) => {
    if (!(await lockOwner(client, target, owner.id))) return false;
    const before = await readVersion(client, target, owner, from);
    if (!before) return false;
    await removeVersion(client, target, owner, from);
    await writeAudit(client, "DELETE", target, owner, from, before, null, actorId);
    return true;
  });
}
