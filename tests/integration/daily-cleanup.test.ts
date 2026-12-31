/** Dọn dữ liệu quá hạn trên DB thật: sát hạn thì giữ, quá hạn mới xóa, một loại lỗi không chặn loại khác. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { addDays } from "@/lib/date-time";
import { pool } from "@/lib/db/pool";
import { runDailyCleanup } from "@/lib/maintenance/daily-cleanup";
import { PNG_BYTES, createWorld, ids, newOutOffice } from "./support/world";

const TODAY = "(NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date";
const cleanUp = () => runDailyCleanup(getVietnamCurrentDate());
/** Giá trị cột đầu tiên của từng dòng. */
const values = async (sql: string) =>
  (await pool.query<unknown[]>({ text: sql, rowMode: "array" })).rows.map(([value]) => value);

beforeAll(createWorld);
afterAll(() => pool.end());
beforeEach(() =>
  pool.query("TRUNCATE notifications, ai_chat_logs, usage_events, user_activity_days, hourly_checks, out_office_requests, photo_holds"),
);

describe("dọn dữ liệu hằng ngày", () => {
  it("thông báo: giữ 3 tháng, tin chưa đọc cũng xóa", async () => {
    await pool.query(
      `INSERT INTO notifications (user_id, title, body, read_at, created_at) VALUES
         ($1, 'còn hạn', 'x', NOW(), NOW() - INTERVAL '3 months' + INTERVAL '1 hour'),
         ($1, 'quá hạn', 'x', NOW(), NOW() - INTERVAL '3 months' - INTERVAL '1 hour'),
         ($1, 'quá hạn, chưa đọc', 'x', NULL, NOW() - INTERVAL '3 months' - INTERVAL '1 hour')`,
      [ids.staffA],
    );
    expect(await cleanUp()).toBe(true);
    expect(await values("SELECT title FROM notifications")).toEqual(["còn hạn"]);
  });

  it("nhật ký trợ lý AI: giữ 90 ngày", async () => {
    await pool.query(
      `INSERT INTO ai_chat_logs (question, status, created_at) VALUES
         ('còn hạn', 'ok', NOW() - INTERVAL '90 days' + INTERVAL '1 hour'),
         ('quá hạn', 'ok', NOW() - INTERVAL '90 days' - INTERVAL '1 hour')`,
    );
    expect(await cleanUp()).toBe(true);
    expect(await values("SELECT question FROM ai_chat_logs")).toEqual(["còn hạn"]);
  });

  it("số liệu gửi đơn và số liệu dùng app: giữ 180 ngày", async () => {
    await pool.query(
      `INSERT INTO usage_events (event_date, event, form, device) VALUES
         (${TODAY} - 180, 'FORM_OPEN', 'LEAVE', 'COMPUTER'), (${TODAY} - 181, 'FORM_OPEN', 'OUT_OFFICE', 'COMPUTER')`,
    );
    await pool.query(
      `INSERT INTO user_activity_days (user_id, day, section) VALUES
         ($1, ${TODAY} - 180, 'LEAVE'), ($1, ${TODAY} - 181, 'LEAVE'), ($1, ${TODAY} - 181, 'HOME')`,
      [ids.staffA],
    );
    expect(await cleanUp()).toBe(true);
    expect(await values("SELECT form FROM usage_events")).toEqual(["LEAVE"]);
    expect(await values(`SELECT ${TODAY} - day FROM user_activity_days`)).toEqual([180]);
  });

  it("phiên đăng nhập: chỉ xóa phiên đã hết hạn", async () => {
    const before = await values("SELECT id FROM sessions ORDER BY id");
    await pool.query("INSERT INTO sessions (id, user_id, expires_at) VALUES ('het-han', $1, NOW())", [ids.staffA]);
    expect(await cleanUp()).toBe(true);
    expect(before.length).toBeGreaterThan(0);
    expect(await values("SELECT id FROM sessions ORDER BY id")).toEqual(before);
  });

  it("ảnh chấm công theo giờ: xóa ảnh, giữ dòng chấm công", async () => {
    await pool.query(
      `INSERT INTO hourly_checks (user_id, work_date, hour, taken_at, time_source, photo_data, photo_type, photo_hash)
       VALUES ($1, ${TODAY} - 600, 8, NOW(), 'CAMERA', $2, 'image/png', 'cu'), ($1, ${TODAY}, 8, NOW(), 'CAMERA', $2, 'image/png', 'moi')`,
      [ids.staffA, PNG_BYTES],
    );
    expect(await cleanUp()).toBe(true);
    expect(await values("SELECT photo_hash FROM hourly_checks ORDER BY photo_hash")).toEqual(["cu", "moi"]);
    expect(await values("SELECT photo_hash FROM hourly_checks WHERE photo_data IS NOT NULL")).toEqual(["moi"]);
  });

  it("ảnh xác nhận đã về: giữ 18 tháng, chỉ mất ảnh; đang khiếu nại thì giữ tiếp", async () => {
    const returned = (owner: "staffA" | "staffB", at: string) => newOutOffice(owner, {
      status: "COMPLETED", return_method: "PHOTO", return_photo_data: PNG_BYTES, return_photo_type: "image/png",
      return_photo_taken_at: at, return_photo_time_source: "EXIF", actual_departure_at: at, actual_return_at: at,
    });
    const rows = async () => new Map((await pool.query("SELECT * FROM out_office_requests")).rows.map((row) => [row.id, row]));
    const [cutoff] = await values(`SELECT (${TODAY} - INTERVAL '18 months')::date::text`) as string[];
    const onTime = await returned("staffA", `${cutoff}T00:00:00+07:00`);
    const late = await returned("staffA", `${addDays(cutoff, -1)}T23:59:00+07:00`);
    const held = await returned("staffB", "2020-01-01T10:00:00+07:00");
    await pool.query("INSERT INTO photo_holds (user_id, reason) VALUES ($1, 'Khiếu nại')", [ids.staffB]);

    const before = await rows();
    expect(await cleanUp()).toBe(true);
    const after = await rows();
    expect(after.get(late)).toEqual({ ...before.get(late), return_photo_data: null });
    expect([after.get(onTime), after.get(held)]).toEqual([before.get(onTime), before.get(held)]);

    await pool.query("DELETE FROM photo_holds");
    expect(await cleanUp()).toBe(true);
    expect((await rows()).get(held).return_photo_data).toBeNull();
  });

  it("xóa hết dù nhiều hơn một đợt", async () => {
    await pool.query(
      `INSERT INTO notifications (user_id, title, body, created_at)
       SELECT $1, 'cũ', 'x', NOW() - INTERVAL '1 year' FROM generate_series(1, 450)`,
      [ids.staffA],
    );
    await pool.query(
      `INSERT INTO user_activity_days (user_id, day, section)
       SELECT $1, ${TODAY} - 200 - n, 'HOME' FROM generate_series(1, 400) n`,
      [ids.staffA],
    );
    expect(await cleanUp()).toBe(true);
    expect(await values("SELECT COUNT(*)::int FROM notifications")).toEqual([0]);
    expect(await values("SELECT COUNT(*)::int FROM user_activity_days")).toEqual([0]);
  });

  it("một loại lỗi thì vẫn dọn các loại khác, lần sau dọn nốt", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await pool.query(
      "INSERT INTO notifications (user_id, title, body, created_at) VALUES ($1, 'cũ', 'x', NOW() - INTERVAL '1 year')",
      [ids.staffA],
    );
    await pool.query("INSERT INTO sessions (id, user_id, expires_at) VALUES ('het-han', $1, NOW())", [ids.staffA]);
    await pool.query("ALTER TABLE notifications RENAME TO notifications_tam");
    try {
      expect(await cleanUp()).toBe(false);
    } finally {
      await pool.query("ALTER TABLE notifications_tam RENAME TO notifications");
    }
    expect(log).toHaveBeenCalledWith("[Daily Cleanup Error] thông báo:", expect.any(String));
    log.mockRestore();
    expect(await values("SELECT COUNT(*)::int FROM sessions WHERE id = 'het-han'")).toEqual([0]);

    expect(await cleanUp()).toBe(true);
    expect(await values("SELECT COUNT(*)::int FROM notifications")).toEqual([0]);
  });
});
