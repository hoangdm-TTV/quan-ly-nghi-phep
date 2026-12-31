import { beforeAll, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/notifications/reminders/route";
import { pool } from "@/lib/db/pool";
import { saveReminderSettingsAction } from "@/lib/notifications/reminder-settings/actions";
import { getReminderSettings } from "@/lib/notifications/reminder-settings/store";
import { actAs, createWorld, form, ids, newLeave, newOutOffice, type UserKey } from "./support/world";

const TWO_DAYS_AGO = new Date(Date.now() - 2 * 86_400_000);
const old = { updated_at: TWO_DAYS_AGO };

beforeAll(createWorld);

const runCron = async () => {
  const response = await GET(
    new NextRequest("http://localhost/api/notifications/reminders", {
      headers: { authorization: "Bearer bi-mat" },
    }),
  );
  return (await response.json()).remindersDispatched as number;
};

it("cron nhắc đúng người, đúng nội dung, mỗi đơn một lần trong ngày", async () => {
  vi.stubEnv("CRON_SECRET", "bi-mat");
  const pending = await newLeave("staffA", old);
  const needsDirector = await newLeave("staffA", { ...old, requires_director_approval: true });
  const levelTwo = await newLeave("director", { ...old, status: "APPROVED_BY_LEAD" });
  const outing = await newOutOffice("staffB", old);
  const departed = await newOutOffice("accountant", {
    ...old,
    status: "APPROVED",
    actual_departure_at: TWO_DAYS_AGO,
  });
  await newLeave("staffA"); // chưa quá 24 giờ

  expect(await runCron()).toBe(5);
  const rows = await pool.query(
    `SELECT u.login_username AS "user", n.type, n.title, n.body, n.url
       FROM notifications n JOIN users u ON u.id = n.user_id`,
  );
  const row = (user: UserKey, title: string, body: string, url: string) => {
    expect(ids[user]).toBeTruthy();
    return { user, type: "REMINDER", title, body, url };
  };
  const leaveTitle = "Đơn nghỉ phép đang chờ xử lý";
  const leaveBody = "Đơn nghỉ phép đang chờ duyệt hơn 24 giờ.";
  const expected = [
    row("managerA", leaveTitle, leaveBody, `/leave/${pending}`),
    ...(["managerA", "director", "director2"] as const).map((user) =>
      row(user, leaveTitle, leaveBody, `/leave/${needsDirector}`),
    ),
    row("director2", leaveTitle, "Đơn đã chờ Giám đốc duyệt hơn 24 giờ.", `/leave/${levelTwo}`),
    row(
      "managerB",
      "Đơn ra ngoài đang chờ xử lý",
      "Đơn xin ra ngoài đang chờ duyệt hơn 24 giờ.",
      `/out-office/${outing}`,
    ),
    row(
      "accountantLeadB",
      "Đơn ra ngoài chờ xác nhận đã về",
      "Đơn đã được duyệt và đang chờ xác nhận nhân viên quay lại hơn 24 giờ.",
      `/out-office/${departed}`,
    ),
  ];
  expect(rows.rows).toHaveLength(expected.length);
  expect(rows.rows).toEqual(expect.arrayContaining(expected));

  expect(await runCron()).toBe(0);
});

describe("cài đặt giờ nhắc", () => {
  const save = (fields: Record<string, string>) => saveReminderSettingsAction({}, form(fields));

  it("chưa lưu thì theo REMINDER_HOUR; Admin lưu thì theo web, có ghi nhật ký", async () => {
    vi.stubEnv("REMINDER_HOUR", "9");
    expect(await getReminderSettings()).toEqual({ enabled: true, hour: 9, updatedAt: null, updatedByName: null });
    actAs("admin");
    expect((await save({ enabled: "on", hour: "7" })).success).toContain("7 giờ");
    expect((await save({ hour: "10" })).success).toBe("Đã tắt tự nhắc đơn.");
    expect(await getReminderSettings()).toMatchObject({ enabled: false, hour: 10, updatedByName: "admin" });
    const logs = await pool.query(
      "SELECT actor_id, before_data, after_data FROM audit_logs WHERE action = 'UPDATE_REMINDER_SETTINGS' ORDER BY created_at",
    );
    expect(logs.rows).toEqual([
      { actor_id: ids.admin, before_data: null, after_data: { enabled: true, hour: 7 } },
      { actor_id: ids.admin, before_data: { enabled: true, hour: 7 }, after_data: { enabled: false, hour: 10 } },
    ]);
  });

  it("giờ sai hoặc không phải Admin thì không lưu", async () => {
    const before = await getReminderSettings();
    actAs("admin");
    for (const hour of ["", "18", "-1", "8.5", "abc"]) expect((await save({ enabled: "on", hour })).error).toBeTruthy();
    expect((await save({ enabled: "on" })).error).toBeTruthy();
    for (const user of ["director", "accountant", "managerA", "staffA"] as const) {
      actAs(user);
      expect(await save({ enabled: "on", hour: "8" })).toEqual({ error: "Chỉ Admin được làm việc này." });
    }
    expect(await getReminderSettings()).toEqual(before);
  });
});
