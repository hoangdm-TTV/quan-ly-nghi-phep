import { beforeAll, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { GET } from "@/app/api/notifications/reminders/route";
import { pool } from "@/lib/db/pool";
import { createWorld, ids, newLeave, newOutOffice, type UserKey } from "./support/world";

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
