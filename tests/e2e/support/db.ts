/**
 * Dữ liệu mẫu cho E2E: tạo tài khoản/phòng ban riêng có dấu "[E2E]" / "@e2e.test"
 * trước khi chạy và xoá sạch sau khi chạy (kể cả thông báo đã gửi cho người thật).
 *
 * Chỉ chạy với PostgreSQL trên máy (localhost). Muốn chạy DB khác phải đặt
 * E2E_ALLOW_REMOTE_DB=1 — KHÔNG dùng với database production.
 */
import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { deflateSync, crc32 } from "node:zlib";
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import {
  loginIpAccountRateKey,
  loginIpRateKey,
  loginRateKey,
} from "../../../lib/auth/login-rate-limit";
import { getMinimumLeaveStartDate } from "../../../lib/leave/notice-period";

export const E2E_EMAIL_DOMAIN = "e2e.test";
export const E2E_NAME_PREFIX = "[E2E]";
/** Gửi qua header X-Forwarded-For để bộ đếm đăng nhập sai của E2E tách khỏi người dùng thật. */
export const E2E_CLIENT_IP = "e2e-playwright";
const STATE_FILE = path.resolve(__dirname, "../.state/fixtures.json");

export type E2eUser = {
  id: string;
  username: string;
  email: string;
  fullName: string;
};

export type E2eFixtures = {
  password: string;
  departmentId: string;
  teamId: string;
  users: Record<"admin" | "manager" | "lead" | "staff", E2eUser>;
  /** Các ngày Thứ 2–Thứ 7 đủ thời hạn báo trước, không trùng ngày lễ. */
  workDates: string[];
  /** Một ngày Chủ nhật ở tương lai: thêm ngày lễ vào đây không ảnh hưởng cách tính ngày nghỉ. */
  sundayDate: string;
};

function loadDotEnv() {
  for (const file of [".env.local", ".env"]) {
    const target = path.resolve(process.cwd(), file);
    if (!fs.existsSync(target)) continue;
    for (const line of fs.readFileSync(target, "utf8").split(/\r?\n/)) {
      const trimmed = line.trim();
      const index = trimmed.indexOf("=");
      if (!trimmed || trimmed.startsWith("#") || index <= 0) continue;
      const key = trimmed.slice(0, index).trim();
      process.env[key] ??= trimmed
        .slice(index + 1)
        .trim()
        .replace(/^['"](.*)['"]$/, "$1");
    }
  }
}

function assertLocalDatabase() {
  if (process.env.E2E_ALLOW_REMOTE_DB === "1") return;
  const url = process.env.DATABASE_URL;
  const host = url ? new URL(url).hostname : process.env.PGHOST || "localhost";
  if (!["localhost", "127.0.0.1", "::1", "[::1]"].includes(host)) {
    throw new Error(
      `E2E từ chối chạy trên database "${host}" (không phải máy local). ` +
        "Đặt E2E_ALLOW_REMOTE_DB=1 nếu chắc chắn đây là database thử nghiệm.",
    );
  }
}

let pool: Pool | undefined;
export function db(): Pool {
  if (!pool) {
    loadDotEnv();
    assertLocalDatabase();
    const url = process.env.DATABASE_URL;
    pool = url
      ? new Pool({ connectionString: url, max: 3 })
      : new Pool({
          host: process.env.PGHOST || "localhost",
          port: Number(process.env.PGPORT || 5432),
          database: process.env.PGDATABASE || "quan_ly_nghi_phep",
          user: process.env.PGUSER || "postgres",
          password: process.env.PGPASSWORD,
          max: 3,
        });
  }
  return pool;
}

export async function closeDb() {
  await pool?.end();
  pool = undefined;
}

/** Ảnh PNG nhỏ hợp lệ làm chữ ký mẫu (form dùng chữ ký đã lưu, không phải vẽ). */
function signaturePngDataUrl(): string {
  const width = 60;
  const height = 20;
  const chunk = (type: string, data: Buffer) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const length = Buffer.alloc(4);
    length.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([length, body, crc]);
  };
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8; // bit depth
  header[9] = 0; // grayscale
  const rows = Buffer.alloc((width + 1) * height, 255);
  for (let y = 0; y < height; y++) {
    rows[y * (width + 1)] = 0; // filter byte
    rows[y * (width + 1) + 1 + ((y * 3) % width)] = 0; // một nét chéo
  }
  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString("base64")}`;
}

function addDays(iso: string, days: number): string {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

async function pickDates(): Promise<{ workDates: string[]; sundayDate: string }> {
  const start = getMinimumLeaveStartDate();
  const holidays = await db().query<{ start_date: string; end_date: string }>(
    `SELECT to_char(start_date, 'YYYY-MM-DD') AS start_date, to_char(end_date, 'YYYY-MM-DD') AS end_date
       FROM holidays WHERE is_active = TRUE AND end_date >= $1::date`,
    [start],
  );
  const isHoliday = (date: string) =>
    holidays.rows.some((h) => date >= h.start_date && date <= h.end_date);
  const workDates: string[] = [];
  for (let offset = 0; workDates.length < 3; offset++) {
    const date = addDays(start, offset);
    if (new Date(`${date}T00:00:00Z`).getUTCDay() !== 0 && !isHoliday(date)) workDates.push(date);
  }
  let sundayDate = addDays(start, 30);
  while (new Date(`${sundayDate}T00:00:00Z`).getUTCDay() !== 0) sundayDate = addDays(sundayDate, 1);
  return { workDates, sundayDate };
}

export async function createFixtures(): Promise<E2eFixtures> {
  await cleanupFixtures();
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const password = `E2e!${randomBytes(9).toString("base64url")}`;
    const passwordHash = await bcrypt.hash(password, 10);
    const signature = signaturePngDataUrl();

    const department = await client.query<{ id: string }>(
      "INSERT INTO departments (name) VALUES ($1) RETURNING id",
      [`${E2E_NAME_PREFIX} Phòng kiểm thử`],
    );
    const departmentId = department.rows[0].id;
    const team = await client.query<{ id: string }>(
      "INSERT INTO teams (name, department_id) VALUES ($1, $2) RETURNING id",
      [`${E2E_NAME_PREFIX} Nhóm kiểm thử`, departmentId],
    );
    const teamId = team.rows[0].id;

    const insertUser = async (
      key: string,
      fullName: string,
      role: string,
      teamIdValue: string | null,
      managerId: string | null,
    ): Promise<E2eUser> => {
      const username = `e2e_${key}`;
      const email = `${key}@${E2E_EMAIL_DOMAIN}`;
      const result = await client.query<{ id: string }>(
        `INSERT INTO users
           (email, login_username, full_name, role, roles, department_id, team_id, manager_id,
            password_hash, is_active, employment_status, signature_data, signature_updated_at)
         VALUES ($1, $2, $3, $4, ARRAY[$4]::varchar[], $5, $6, $7, $8, TRUE, 'ACTIVE', $9, NOW())
         RETURNING id`,
        [email, username, fullName, role, departmentId, teamIdValue, managerId, passwordHash, signature],
      );
      return { id: result.rows[0].id, username, email, fullName };
    };

    const admin = await insertUser("admin", "E2E Quản Trị", "ADMIN", null, null);
    const manager = await insertUser("manager", "E2E Trưởng Phòng", "MANAGER", null, admin.id);
    const lead = await insertUser("lead", "E2E Trưởng Nhóm", "TEAM_LEAD", teamId, manager.id);
    const staff = await insertUser("staff", "E2E Nhân Viên", "STAFF", teamId, manager.id);
    await client.query("INSERT INTO team_leads (user_id, team_id) VALUES ($1, $2)", [lead.id, teamId]);
    await client.query("COMMIT");

    const fixtures: E2eFixtures = {
      password,
      departmentId,
      teamId,
      users: { admin, manager, lead, staff },
      ...(await pickDates()),
    };
    fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true });
    fs.writeFileSync(STATE_FILE, JSON.stringify(fixtures, null, 2));
    return fixtures;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

/** Đọc dữ liệu mẫu do global-setup tạo. */
export function fixtures(): E2eFixtures {
  return JSON.parse(fs.readFileSync(STATE_FILE, "utf8"));
}

/**
 * Xoá mọi dữ liệu do E2E sinh ra. Chỉ chạm vào bản ghi của tài khoản @e2e.test,
 * đơn của họ, và phòng ban/team/ngày lễ có tên bắt đầu bằng "[E2E]".
 */
export async function cleanupFixtures(): Promise<void> {
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const users = await client.query<{ id: string; login_username: string; email: string }>(
      "SELECT id, login_username, email FROM users WHERE email LIKE $1",
      [`%@${E2E_EMAIL_DOMAIN}`],
    );
    const userIds = users.rows.map((u) => u.id);
    const requests = await client.query<{ id: string }>(
      `SELECT id FROM leave_requests WHERE employee_id = ANY($1::uuid[])
       UNION ALL
       SELECT id FROM out_office_requests WHERE employee_id = ANY($1::uuid[])`,
      [userIds],
    );
    const requestIds = requests.rows.map((r) => r.id);

    // Thông báo trỏ tới đơn E2E (kể cả thông báo gửi cho Giám đốc/Bảo vệ/Kế toán thật).
    await client.query(
      `DELETE FROM notifications n
        WHERE n.user_id = ANY($1::uuid[])
           OR EXISTS (SELECT 1 FROM unnest($2::uuid[]) AS r(id) WHERE n.url LIKE '%' || r.id::text || '%')`,
      [userIds, requestIds],
    );
    for (const table of ["approval_history", "request_change_history", "reminder_dispatches"]) {
      await client.query(`DELETE FROM ${table} WHERE request_id = ANY($1::uuid[])`, [requestIds]);
    }
    await client.query("DELETE FROM approval_history WHERE approver_id = ANY($1::uuid[])", [userIds]);
    await client.query(
      "DELETE FROM request_signatures WHERE request_id = ANY($1::uuid[]) OR signer_id = ANY($2::uuid[])",
      [requestIds, userIds],
    );
    await client.query(
      "DELETE FROM audit_logs WHERE actor_id = ANY($1::uuid[]) OR entity_id = ANY($2::uuid[])",
      [userIds, [...userIds, ...requestIds]],
    );
    await client.query(
      "DELETE FROM leave_notice_exceptions WHERE employee_id = ANY($1::uuid[]) OR granted_by = ANY($1::uuid[])",
      [userIds],
    );
    await client.query("DELETE FROM leave_requests WHERE employee_id = ANY($1::uuid[])", [userIds]);
    await client.query("DELETE FROM out_office_requests WHERE employee_id = ANY($1::uuid[])", [userIds]);
    // sessions, push_subscriptions, team_leads, leave_entitlements: ON DELETE CASCADE.
    await client.query("DELETE FROM users WHERE id = ANY($1::uuid[])", [userIds]);

    await client.query("DELETE FROM holidays WHERE name LIKE $1", [`${E2E_NAME_PREFIX}%`]);
    await client.query("DELETE FROM teams WHERE name LIKE $1", [`${E2E_NAME_PREFIX}%`]);
    await client.query("DELETE FROM departments WHERE name LIKE $1", [`${E2E_NAME_PREFIX}%`]);

    const identifiers = users.rows.flatMap((u) => [u.login_username, u.email]).filter(Boolean);
    const rateKeys = [
      loginIpRateKey(E2E_CLIENT_IP),
      ...identifiers.flatMap((id) => [loginRateKey(id), loginIpAccountRateKey(E2E_CLIENT_IP, id)]),
    ];
    await client.query("DELETE FROM login_rate_limits WHERE rate_key = ANY($1::text[])", [rateKeys]);
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
}

export async function latestRequest(
  table: "leave_requests" | "out_office_requests",
  employeeId: string,
): Promise<{ id: string; status: string } | undefined> {
  const result = await db().query<{ id: string; status: string }>(
    `SELECT id, status FROM ${table} WHERE employee_id = $1 ORDER BY created_at DESC LIMIT 1`,
    [employeeId],
  );
  return result.rows[0];
}

export async function requestStatus(
  table: "leave_requests" | "out_office_requests",
  id: string,
): Promise<string | undefined> {
  const result = await db().query<{ status: string }>(`SELECT status FROM ${table} WHERE id = $1`, [id]);
  return result.rows[0]?.status;
}
