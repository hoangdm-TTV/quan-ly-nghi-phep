/** Dữ liệu mẫu + hàm tiện ích cho test tích hợp. Chỉ dùng với DB test đã được đánh dấu. */
import { randomBytes } from "node:crypto";
import { pool } from "@/lib/db/pool";
import { createSession } from "@/lib/auth/session";
import { PHOTO_NOTICE_VERSION } from "@/lib/photos/rules";
import type { UserRole } from "@/lib/types/user";
import { TEST_DATABASE_MARKER } from "./test-database";

type UserSpec = {
  roles: UserRole[];
  dept?: "A" | "B";
  team?: "A1" | "A2" | "B1";
  manager?: string;
  leads?: Array<"A1" | "A2" | "B1">;
};

/**
 * Phòng A: Trưởng phòng managerA, team A1 (Trưởng nhóm leadA) và team A2.
 * Phòng B: Trưởng phòng managerB, team B1 (Trưởng nhóm leadB).
 * Thứ tự quan trọng: quản lý trực tiếp phải đứng trước nhân viên.
 */
const USERS = {
  admin: { roles: ["ADMIN"] },
  director: { roles: ["DIRECTOR"], manager: "admin" },
  director2: { roles: ["DIRECTOR"], manager: "admin" },
  accountant: { roles: ["ACCOUNTANT"], manager: "director" },
  security: { roles: ["SECURITY"], manager: "director" },
  managerA: { roles: ["MANAGER"], dept: "A", manager: "director" },
  managerB: { roles: ["MANAGER"], dept: "B", manager: "director" },
  leadA: { roles: ["TEAM_LEAD"], dept: "A", team: "A1", manager: "managerA", leads: ["A1"] },
  leadB: { roles: ["TEAM_LEAD"], dept: "B", team: "B1", manager: "managerB", leads: ["B1"] },
  staffA: { roles: ["STAFF"], dept: "A", team: "A1", manager: "managerA" },
  peerA: { roles: ["STAFF"], dept: "A", team: "A1", manager: "managerA" },
  staffA2: { roles: ["STAFF"], dept: "A", team: "A2", manager: "managerA" },
  staffB: { roles: ["STAFF"], dept: "B", team: "B1", manager: "managerB" },
  /** Thuộc phòng B nhưng quản lý trực tiếp là Trưởng phòng A. */
  crossStaff: { roles: ["STAFF"], dept: "B", team: "B1", manager: "managerA" },
  /** Kế toán kiêm Trưởng nhóm B1. */
  accountantLeadB: { roles: ["ACCOUNTANT", "TEAM_LEAD"], dept: "B", manager: "managerB", leads: ["B1"] },
  /** Trưởng phòng A kiêm Trưởng nhóm B1 ở phòng khác. */
  managerALeadB: { roles: ["MANAGER", "TEAM_LEAD"], dept: "A", manager: "director", leads: ["B1"] },
} satisfies Record<string, UserSpec>;

export type UserKey = keyof typeof USERS;
export const USER_KEYS = Object.keys(USERS) as UserKey[];
export const ids = {} as Record<UserKey, string>;
const tokens = {} as Record<UserKey, string>;

export async function createWorld() {
  const check = await pool.query<{ marker: string | null }>(
    `SELECT shobj_description(oid, 'pg_database') AS marker
       FROM pg_database WHERE datname = current_database()`,
  );
  if (check.rows[0]?.marker !== TEST_DATABASE_MARKER) {
    throw new Error("Không phải DB test tích hợp: dừng, không ghi gì.");
  }
  await pool.query("TRUNCATE users, departments, teams, leave_requests, out_office_requests CASCADE");
  await pool.query("TRUNCATE approval_history, request_change_history, request_signatures, notifications");

  const insert = async (sql: string, params: unknown[]) =>
    (await pool.query<{ id: string }>(`${sql} RETURNING id`, params)).rows[0].id;
  const depts: Record<string, string> = {};
  for (const name of ["A", "B"]) {
    depts[name] = await insert("INSERT INTO departments (name) VALUES ($1)", [`Phòng ${name}`]);
  }
  const teams: Record<string, string> = {};
  for (const name of ["A1", "A2", "B1"]) {
    teams[name] = await insert("INSERT INTO teams (name, department_id) VALUES ($1, $2)", [
      `Team ${name}`,
      depts[name[0]],
    ]);
  }
  for (const key of USER_KEYS) {
    const spec: UserSpec = USERS[key];
    ids[key] = await insert(
      `INSERT INTO users (email, login_username, full_name, role, roles, department_id, team_id, manager_id,
                          is_active, employment_status)
       VALUES ($1, $2, $2, $3, $4, $5, $6, $7, TRUE, 'ACTIVE')`,
      [
        `${key}@integration.test`,
        key,
        spec.roles[0],
        spec.roles,
        spec.dept ? depts[spec.dept] : null,
        spec.team ? teams[spec.team] : null,
        spec.manager ? ids[spec.manager as UserKey] : null,
      ],
    );
    for (const team of spec.leads ?? []) {
      await pool.query("INSERT INTO team_leads (user_id, team_id) VALUES ($1, $2)", [ids[key], teams[team]]);
    }
    tokens[key] = (await createSession(ids[key])).sessionId;
  }
  await pool.query("INSERT INTO photo_consents (user_id, notice_version) SELECT id, $1 FROM users", [PHOTO_NOTICE_VERSION]);
}

/** Đăng nhập bằng phiên thật trong bảng sessions; null = chưa đăng nhập. */
export function actAs(key: UserKey | null) {
  const jar = (globalThis as { __testCookies?: Map<string, string> }).__testCookies!;
  jar.clear();
  if (key) jar.set("app_session_id", tokens[key]);
}

export function form(fields: Record<string, string | Blob>): FormData {
  const data = new FormData();
  for (const [name, value] of Object.entries(fields)) data.set(name, value);
  return data;
}

export type Table = "leave_requests" | "out_office_requests";

async function insertRow(table: Table, row: Record<string, unknown>): Promise<string> {
  const columns = Object.keys(row);
  const result = await pool.query<{ id: string }>(
    `INSERT INTO ${table} (${columns.join(", ")})
     VALUES (${columns.map((_, i) => `$${i + 1}`).join(", ")}) RETURNING id`,
    Object.values(row),
  );
  return result.rows[0].id;
}

/** Ghi thẳng đơn vào DB (ngày cố định trong tương lai gần, không phụ thuộc quy tắc nộp đơn). */
export function newLeave(owner: UserKey, extra: Record<string, unknown> = {}) {
  return insertRow("leave_requests", {
    employee_id: ids[owner],
    start_date: LEAVE_DATE,
    end_date: LEAVE_DATE,
    duration_days: 1,
    contact_phone: "0900000000",
    reason: "Lý do ban đầu",
    status: "PENDING",
    ...extra,
  });
}

export function newOutOffice(owner: UserKey, extra: Record<string, unknown> = {}) {
  return insertRow("out_office_requests", {
    employee_id: ids[owner],
    request_date: LEAVE_DATE,
    start_time: "09:00",
    end_time: "10:00",
    estimated_hours: 1,
    request_kind: "OUTING",
    reason_type: "WORK",
    reason: "Lý do ban đầu",
    status: "PENDING",
    ...extra,
  });
}

/** Thứ Tư gần nhất cách hôm nay ít nhất 14 ngày: ngày làm việc và đủ thời hạn báo trước. */
export const LEAVE_DATE = (() => {
  const date = new Date(Date.now() + 14 * 86_400_000);
  while (date.getUTCDay() !== 3) date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
})();

/** Toàn bộ dòng đơn + số dòng lịch sử/chữ ký: so trước và sau để chắc chắn bị từ chối thì không ghi gì. */
export async function snapshot(table: Table, id: string) {
  const result = await pool.query(
    `SELECT to_jsonb(r) AS row,
            (SELECT COUNT(*)::int FROM approval_history WHERE request_id = r.id) AS approvals,
            (SELECT COUNT(*)::int FROM request_change_history WHERE request_id = r.id) AS changes,
            (SELECT COUNT(*)::int FROM request_signatures WHERE request_id = r.id) AS signatures,
            (SELECT COUNT(*)::int FROM notifications WHERE url LIKE '%' || r.id::text || '%') AS notifications
       FROM ${table} r WHERE r.id = $1`,
    [id],
  );
  return result.rows[0];
}

export async function statusOf(table: Table, id: string): Promise<string | undefined> {
  const result = await pool.query<{ status: string }>(`SELECT status FROM ${table} WHERE id = $1`, [id]);
  return result.rows[0]?.status;
}

/** Tệp PNG tối thiểu: chỉ cần đúng chữ ký đầu tệp. */
export const PNG_BYTES = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  randomBytes(32),
]);
