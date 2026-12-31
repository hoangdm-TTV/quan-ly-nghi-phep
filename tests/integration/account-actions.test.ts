/** Hành vi trên DB thật của: thêm/sửa/xoá nhân viên (quản trị nhân sự) và tự đổi mật khẩu. */
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { deleteEmployeeAction, saveEmployeeAction } from "@/lib/admin/actions";
import { loginRateKey, passwordChangeRateLimit, RATE_LIMITED_MESSAGE } from "@/lib/auth/login-rate-limit";
import { hashPassword, verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { pool } from "@/lib/db/pool";
import { changePasswordAction } from "@/lib/profile/actions";
import { actAs, createWorld, form, ids, newLeave, type UserKey } from "./support/world";

const MISSING_ID = "3f0c1f4e-6c1b-4b52-9d8e-0a4b5c6d7e8f";
const OLD_PASSWORD = "mat-khau-cu";
const NEW_PASSWORD = "mat-khau-moi";

async function userRow(id: string) {
  return (await pool.query("SELECT * FROM users WHERE id = $1", [id])).rows[0];
}
async function userByEmail(email: string) {
  return (await pool.query("SELECT * FROM users WHERE email = $1", [email])).rows[0];
}
async function count(table: string, column: string, value: string): Promise<number> {
  const result = await pool.query<{ n: number }>(
    `SELECT COUNT(*)::int AS n FROM ${table} WHERE ${column} = $1`, [value],
  );
  return result.rows[0].n;
}
const sessionCount = (key: UserKey) => count("sessions", "user_id", ids[key]);
async function audits() {
  return (await pool.query(
    "SELECT actor_id, action, entity_type, entity_id, before_data, after_data FROM audit_logs ORDER BY created_at",
  )).rows;
}
async function ledTeams(userId: string): Promise<string[]> {
  const result = await pool.query<{ team_id: string }>("SELECT team_id FROM team_leads WHERE user_id = $1", [userId]);
  return result.rows.map((row) => row.team_id);
}
async function teamId(name: string): Promise<string> {
  return (await pool.query<{ id: string }>("SELECT id FROM teams WHERE name = $1", [`Team ${name}`])).rows[0].id;
}
async function addFailedLogins(key: string, attempts: number) {
  await pool.query(
    "INSERT INTO login_rate_limits (rate_key, window_started_at, failed_attempts) VALUES ($1, NOW(), $2)",
    [key, attempts],
  );
}
/** Cho câu lệnh trên bảng này luôn lỗi trong lúc chạy `fn`, để thử rollback. */
async function withBrokenTable(table: string, event: "INSERT" | "DELETE", fn: () => Promise<void>) {
  await pool.query(
    "CREATE OR REPLACE FUNCTION test_fail() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'test'; END $$",
  );
  await pool.query(`CREATE TRIGGER test_fail BEFORE ${event} ON ${table} FOR EACH ROW EXECUTE FUNCTION test_fail()`);
  try {
    await fn();
  } finally {
    await pool.query(`DROP TRIGGER test_fail ON ${table}`);
  }
}

beforeEach(async () => {
  await createWorld();
  await pool.query("TRUNCATE login_rate_limits");
  vi.mocked(revalidatePath).mockClear();
});
afterAll(() => pool.end());

describe("lưu nhân viên", () => {
  type Fields = Record<string, string | string[]>;
  /** Trường lặp (roles, ledTeamIds) truyền bằng mảng như form thật. */
  function save(fields: Fields) {
    const data = new FormData();
    for (const [name, value] of Object.entries(fields)) {
      for (const item of [value].flat()) data.append(name, item);
    }
    actAs("admin");
    return saveEmployeeAction({}, data);
  }
  const newcomer: Fields = {
    fullName: "Nhân viên mới", email: "Moi@Integration.test", loginUsername: "NhanVien.Moi", employeeCode: "NV01",
    role: "STAFF", roles: ["STAFF"], position: "Kế hoạch", isActive: "true", password: NEW_PASSWORD,
  };
  const editStaffA = (fields: Fields = {}): Fields => ({
    id: ids.staffA, fullName: "Tên đã sửa", email: "staffA@integration.test", loginUsername: "staffA",
    role: "STAFF", roles: ["STAFF"], isActive: "true", ...fields,
  });

  it("thêm mới: ghi hồ sơ, team phụ trách, nhật ký không chứa mật khẩu", async () => {
    const team = await teamId("A1");
    const dept = (await userRow(ids.staffA)).department_id;
    expect(await save({
      ...newcomer, role: "TEAM_LEAD", roles: ["TEAM_LEAD", "ACCOUNTANT"], departmentId: dept, teamId: team,
      managerId: ids.managerA, ledTeamIds: [team, team], overtimeCapMinutes: "180",
    })).toEqual({ success: "Đã lưu hồ sơ nhân sự." });
    const saved = await userByEmail("moi@integration.test");
    expect(saved).toMatchObject({
      full_name: "Nhân viên mới", login_username: "nhanvien.moi", employee_code: "NV01", role: "TEAM_LEAD",
      roles: ["TEAM_LEAD", "ACCOUNTANT"], position: "Kế hoạch", department_id: dept, team_id: team,
      manager_id: ids.managerA, is_active: true, employment_status: "ACTIVE", overtime_cap_minutes: 180,
    });
    expect(await verifyPassword(NEW_PASSWORD, saved.password_hash)).toBe(true);
    expect(await ledTeams(saved.id)).toEqual([team]);
    const [log, ...others] = await audits();
    expect(others).toEqual([]);
    expect(log).toMatchObject({
      actor_id: ids.admin, action: "CREATE_EMPLOYEE", entity_type: "USER", entity_id: saved.id, before_data: null,
      after_data: { fullName: "Nhân viên mới" },
    });
    expect(JSON.stringify(log)).not.toContain(NEW_PASSWORD);
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([["/admin/hr"], ["/"]]);
  });

  it("sửa: ghi nội dung mới, nhật ký trước/sau; không đổi mật khẩu thì giữ phiên và mật khẩu cũ", async () => {
    await pool.query("UPDATE users SET password_hash = 'cu' WHERE id = $1", [ids.staffA]);
    expect(await save(editStaffA({ position: "Trưởng ca" }))).toEqual({ success: "Đã lưu hồ sơ nhân sự." });
    expect(await userRow(ids.staffA)).toMatchObject({
      full_name: "Tên đã sửa", position: "Trưởng ca", email: "staffa@integration.test", login_username: "staffa",
      department_id: null, team_id: null, manager_id: null, password_hash: "cu", overtime_cap_minutes: 60,
    });
    expect(await audits()).toMatchObject([{
      actor_id: ids.admin, action: "UPDATE_EMPLOYEE", entity_id: ids.staffA,
      before_data: { full_name: "staffA", manager_id: ids.managerA, led_team_ids: [] },
      after_data: { fullName: "Tên đã sửa", position: "Trưởng ca" },
    }]);
    expect(await sessionCount("staffA")).toBe(1);
  });

  it("đặt lại mật khẩu: đổi hash, huỷ mọi phiên, xoá bộ đếm đăng nhập sai", async () => {
    await addFailedLogins(loginRateKey("staffa"), 50);
    expect(await save(editStaffA({ password: NEW_PASSWORD }))).toHaveProperty("success");
    expect(await verifyPassword(NEW_PASSWORD, (await userRow(ids.staffA)).password_hash)).toBe(true);
    expect(await sessionCount("staffA")).toBe(0);
    expect(await count("login_rate_limits", "rate_key", loginRateKey("staffa"))).toBe(0);
    expect(JSON.stringify(await audits())).not.toContain(NEW_PASSWORD);
  });

  it("cho nghỉ việc: khoá tài khoản, huỷ mọi phiên; người khác giữ phiên", async () => {
    expect(await save(editStaffA({ employmentStatus: "TERMINATED" }))).toHaveProperty("success");
    expect(await userRow(ids.staffA)).toMatchObject({ is_active: false, employment_status: "TERMINATED" });
    expect([await sessionCount("staffA"), await sessionCount("peerA")]).toEqual([0, 1]);
  });

  it("bỏ vai trò Trưởng nhóm thì xoá hết team phụ trách", async () => {
    expect(await ledTeams(ids.leadA)).toHaveLength(1);
    expect(await save(editStaffA({
      id: ids.leadA, email: "leadA@integration.test", loginUsername: "leadA", ledTeamIds: [await teamId("A1")],
    }))).toHaveProperty("success");
    expect(await ledTeams(ids.leadA)).toEqual([]);
  });

  it.each<[string, () => Promise<Fields>, string]>([
    ["team khác phòng", async () => ({ departmentId: (await userRow(ids.staffA)).department_id, teamId: await teamId("B1") }), "Team đã chọn không thuộc phòng ban này."],
    ["team không tồn tại", async () => ({ teamId: MISSING_ID }), "Team đã chọn không thuộc phòng ban này."],
    ["quản lý không tồn tại", async () => ({ managerId: MISSING_ID }), "Quản lý trực tiếp không tồn tại hoặc đã bị khóa."],
    ["email đã dùng", async () => ({ email: "peerA@integration.test".toLowerCase() }), "Email, tên tài khoản đăng nhập hoặc mã nhân viên đã được sử dụng."],
    ["team phụ trách không tồn tại", async () => ({ role: "TEAM_LEAD", roles: ["TEAM_LEAD"], ledTeamIds: [MISSING_ID] }), "Team phụ trách không tồn tại hoặc đã bị xoá."],
  ])("từ chối và không ghi gì: %s", async (_name, fields, message) => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    // Email mẫu có chữ hoa còn action lưu chữ thường: đưa về cùng dạng để thử trùng.
    await pool.query("UPDATE users SET email = LOWER(email)");
    const extra = await fields();
    const before = await userRow(ids.staffA);
    expect(await save(editStaffA(extra))).toEqual({ error: message });
    expect(await userRow(ids.staffA)).toEqual(before);
    expect(await save({ ...newcomer, ...extra })).toEqual({ error: message });
    expect(await count("users", "login_username", "nhanvien.moi")).toBe(0);
    expect(await audits()).toEqual([]);
    expect(revalidatePath).not.toHaveBeenCalled();
    log.mockRestore();
  });

  it("lỗi DB giữa chừng: huỷ hết, log chỉ có mã lỗi", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const before = await userRow(ids.staffA);
    const failed = { error: "Không thể lưu thông tin nhân sự lúc này." };
    // Sửa: hỏng ở câu cuối (xoá phiên). Thêm: hỏng ở câu ghi nhật ký.
    await withBrokenTable("sessions", "DELETE", async () => {
      expect(await save(editStaffA({ password: NEW_PASSWORD }))).toEqual(failed);
    });
    await withBrokenTable("audit_logs", "INSERT", async () => {
      expect(await save(newcomer)).toEqual(failed);
    });
    expect(log.mock.calls).toEqual(Array(2).fill(["[HR Save Employee Error]", { code: "P0001" }]));
    expect(await userRow(ids.staffA)).toEqual(before);
    expect(await userByEmail("moi@integration.test")).toBeUndefined();
    expect(await audits()).toEqual([]);
    log.mockRestore();
  });
});

describe("xoá nhân viên", () => {
  function remove(id: string) {
    actAs("admin");
    return deleteEmployeeAction({}, form({ id }));
  }

  it("xoá được người chưa có dữ liệu liên quan, kèm phiên đăng nhập", async () => {
    expect(await remove(ids.staffA)).toEqual({ success: "Đã xóa nhân viên." });
    expect(await userRow(ids.staffA)).toBeUndefined();
    expect(await sessionCount("staffA")).toBe(0);
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([["/admin/hr"]]);
    expect(await remove(ids.staffA)).toEqual({ error: "Không tìm thấy nhân viên." });
  });

  it("giữ lại người có đơn, có nhân sự trực thuộc, đang đăng nhập", async () => {
    await newLeave("staffA");
    for (const key of ["staffA", "managerA"] as const) {
      expect((await remove(ids[key])).error).toContain("Nhân viên đã có đơn, lịch sử hoặc nhân sự trực thuộc.");
      expect(await userRow(ids[key])).toBeDefined();
    }
    expect(await remove(ids.admin)).toEqual({ error: "Không thể xóa tài khoản đang đăng nhập." });
    expect(await remove("abc")).toEqual({ error: "Mã nhân viên không hợp lệ." });
    expect(revalidatePath).not.toHaveBeenCalled();
  });

  it.each([
    ["lần chấm", "INSERT INTO hourly_checks (user_id, work_date, hour, taken_at, time_source, photo_type, photo_hash) VALUES ($1, '2026-12-01', 8, NOW(), 'CAMERA', 'image/png', 'a')"],
    ["lần chấm Admin đã xóa", "INSERT INTO hourly_deleted_checks (id, user_id, work_date, hour, taken_at, time_source, photo_type, photo_hash, created_at) VALUES (gen_random_uuid(), $1, '2026-12-01', 8, NOW(), 'CAMERA', 'image/png', 'a', NOW())"],
    ["cài đặt giờ chấm", "INSERT INTO hourly_check_members (user_id, starts_on, required_hours, auto_deduct) VALUES ($1, '2026-12-01', '{8}', TRUE)"],
    ["số giờ trừ đã sửa", "INSERT INTO hourly_check_adjustments (user_id, work_date, deducted_hours) VALUES ($1, '2026-12-01', 1)"],
    ["ảnh đang giữ vì khiếu nại", "INSERT INTO photo_holds (user_id, reason) VALUES ($1, 'Khiếu nại')"],
  ])("không xoá được người còn dữ liệu chấm công theo giờ: %s", async (_name, sql) => {
    await pool.query(sql, [ids.staffA]);
    expect((await remove(ids.staffA)).error).toContain("Hãy khóa tài khoản để giữ lịch sử thay vì xóa.");
    expect(await userRow(ids.staffA)).toBeDefined();
    expect(await sessionCount("staffA")).toBe(1);
  });

  it("DB chặn xoá (khoá ngoại hoặc lỗi khác) → báo lỗi, giữ nguyên", async () => {
    await pool.query(
      `INSERT INTO leave_notice_exceptions (employee_id, leave_start_date, granted_by, reason, created_at, expires_at)
       VALUES ($1, CURRENT_DATE, $2, 'Việc gấp', NOW(), NOW() + INTERVAL '1 day')`,
      [ids.staffB, ids.director2],
    );
    expect((await remove(ids.director2)).error).toContain("Nhân viên đã có đơn hoặc dữ liệu liên quan.");
    expect(await userRow(ids.director2)).toBeDefined();
    await withBrokenTable("users", "DELETE", async () => {
      expect(await remove(ids.staffA)).toEqual({ error: "Không thể xóa nhân viên lúc này." });
    });
    expect(await sessionCount("staffA")).toBe(1);
  });
});

describe("tự đổi mật khẩu", () => {
  const rateKey = () => passwordChangeRateLimit(ids.staffA).key;
  function change(currentPassword: string, newPassword = NEW_PASSWORD, confirmPassword = newPassword) {
    actAs("staffA");
    return changePasswordAction(null, form({ currentPassword, newPassword, confirmPassword }));
  }
  const passwordIs = async (password: string) =>
    verifyPassword(password, (await userRow(ids.staffA)).password_hash);
  const failedAttempts = async () =>
    (await pool.query("SELECT failed_attempts FROM login_rate_limits WHERE rate_key = $1", [rateKey()]))
      .rows[0]?.failed_attempts;

  beforeEach(async () => {
    await pool.query("UPDATE users SET password_hash = $2 WHERE id = $1", [ids.staffA, await hashPassword(OLD_PASSWORD)]);
    // Phiên trên thiết bị khác.
    await createSession(ids.staffA);
  });

  it("đúng mật khẩu: đổi, giữ phiên hiện tại, huỷ phiên khác, xoá bộ đếm", async () => {
    await addFailedLogins(loginRateKey("staffA"), 3);
    await addFailedLogins(rateKey(), 4);
    expect(await change(OLD_PASSWORD)).toEqual({ success: true });
    expect(await passwordIs(NEW_PASSWORD)).toBe(true);
    expect(await sessionCount("staffA")).toBe(1);
    expect(await sessionCount("peerA")).toBe(1);
    expect((await pool.query("SELECT 1 FROM login_rate_limits")).rowCount).toBe(0);
    expect(vi.mocked(revalidatePath).mock.calls).toEqual([["/profile"]]);
    // Phiên hiện tại còn dùng được.
    expect(await change(NEW_PASSWORD, "mat-khau-moi-2")).toEqual({ success: true });
  });

  it("sai mật khẩu: vẫn lưu lần đếm; đủ 5 lần thì chặn kể cả khi nhập đúng", async () => {
    for (let attempt = 1; attempt <= 5; attempt++) {
      expect(await change("sai-mat-khau")).toEqual({ error: "Mật khẩu hiện tại không chính xác." });
      expect(await failedAttempts()).toBe(attempt);
    }
    expect(await change(OLD_PASSWORD)).toEqual({ error: RATE_LIMITED_MESSAGE });
    expect(await passwordIs(OLD_PASSWORD)).toBe(true);
    expect(await sessionCount("staffA")).toBe(2);
  });

  it("7 lần thử song song không lách được giới hạn 5 lần", async () => {
    const results = await Promise.all(Array.from({ length: 7 }, () => change("sai-mat-khau")));
    expect(results.filter((r) => r.error === RATE_LIMITED_MESSAGE)).toHaveLength(2);
    expect(await failedAttempts()).toBe(5);
  });

  it("từ chối dữ liệu sai trước khi đụng DB", async () => {
    expect(await change(OLD_PASSWORD, "ngan")).toEqual({ error: "Mật khẩu mới phải có ít nhất 8 ký tự." });
    expect(await change(OLD_PASSWORD, NEW_PASSWORD, "khac-nhau")).toEqual({ error: "Mật khẩu xác nhận không khớp." });
    expect(await change(OLD_PASSWORD, OLD_PASSWORD)).toEqual({ error: "Mật khẩu mới phải khác mật khẩu hiện tại." });
    expect(await failedAttempts()).toBeUndefined();
  });

  it("lỗi DB giữa chừng: giữ mật khẩu cũ và mọi phiên", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await withBrokenTable("sessions", "DELETE", async () => {
      expect(await change(OLD_PASSWORD)).toEqual({ error: "Không thể cập nhật mật khẩu lúc này. Vui lòng thử lại sau." });
    });
    expect(log).toHaveBeenCalledWith("[Change Password Error]", expect.anything());
    log.mockRestore();
    expect(await passwordIs(OLD_PASSWORD)).toBe(true);
    expect(await sessionCount("staffA")).toBe(2);
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});
