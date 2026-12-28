/** Bảng công trên DB thật: ai tải/công bố được, ai xem được của ai, và đổi mã NV318/NV319. */
import fs from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { pool } from "@/lib/db/pool";
import { getSafeUserById } from "@/lib/db/queries/users";
import { deleteTimesheetAction, publishTimesheetAction, uploadTimesheetAction } from "@/lib/timesheet/actions";
import { getMyTimesheet, getMyTimesheetMonths, getTimesheetRow, getTimesheetSummaries } from "@/lib/timesheet/queries";
import { timesheetFile, type SheetPerson } from "../unit/timesheet-workbook";
import { USER_KEYS, actAs, createWorld, form, ids, type UserKey } from "./support/world";

const MONTH = "2026-11";
const roleOf = new Map<UserKey, string[]>();
const keysWith = (...roles: string[]) => USER_KEYS.filter((key) => roleOf.get(key)!.some((role) => roles.includes(role)));

/** Mỗi người trong "công ty" có một dòng công, giờ khác nhau để nhận ra nhầm người. */
const people = (extraHours = 0): SheetPerson[] =>
  USER_KEYS.map((key, index) => ({
    code: `T${index}`, name: key, days: { 2: [index + 1 + extraHours] }, totals: [1, index + 1 + extraHours, 0, 0, 0, 0, 0, 0, 0],
  }));

function upload(actor: UserKey, rows = people()) {
  actAs(actor);
  const file = new File([new Uint8Array(timesheetFile(rows))], "cong.xlsx");
  return uploadTimesheetAction(null, form({ month: MONTH, file }));
}
async function sheetId(status: string) {
  return (await getTimesheetSummaries()).find((item) => item.status === status)?.id ?? "";
}
async function rowIdOf(key: UserKey, status: string): Promise<string> {
  const result = await pool.query(
    "SELECT r.id FROM timesheet_rows r JOIN timesheets t ON t.id = r.timesheet_id WHERE r.user_id = $1 AND t.status = $2",
    [ids[key], status],
  );
  return result.rows[0].id;
}
async function publish(actor: UserKey) {
  const id = await sheetId("DRAFT");
  actAs(actor);
  return publishTimesheetAction(null, form({ id }));
}
/** Những người mở được dòng công này theo id. */
async function viewersOf(rowId: string): Promise<UserKey[]> {
  const viewers: UserKey[] = [];
  for (const key of USER_KEYS) {
    if (await getTimesheetRow((await getSafeUserById(ids[key]))!, rowId)) viewers.push(key);
  }
  return viewers;
}

beforeAll(async () => {
  await createWorld();
  for (const [index, key] of USER_KEYS.entries()) {
    await pool.query("UPDATE users SET employee_code = $1 WHERE id = $2", [`T${index}`, ids[key]]);
    roleOf.set(key, (await getSafeUserById(ids[key]))!.roles);
  }
});
beforeEach(() => pool.query("DELETE FROM timesheets"));
afterAll(() => pool.end());

describe("bảng công", () => {
  it("chỉ Admin tải lên, công bố, xoá được", async () => {
    const managers = keysWith("ADMIN");
    const others = USER_KEYS.filter((key) => !managers.includes(key));
    expect(managers.length).toBeGreaterThan(0);
    for (const key of others) expect((await upload(key)).error).toContain("không có quyền");
    expect(await getTimesheetSummaries()).toEqual([]);

    expect((await upload(managers[0])).success).toBeTruthy();
    const id = await sheetId("DRAFT");
    for (const key of others) {
      actAs(key);
      expect((await publishTimesheetAction(null, form({ id }))).error).toContain("không có quyền");
      expect((await deleteTimesheetAction(null, form({ id }))).error).toContain("không có quyền");
    }
    expect(await sheetId("DRAFT")).toBe(id);
  });

  it("chưa công bố: không gắn vào công của ai, chỉ Admin mở được", async () => {
    await upload(keysWith("ADMIN")[0]);
    expect(await getMyTimesheetMonths(ids.staffA)).toEqual([]);
    expect(await getMyTimesheet(ids.staffA, MONTH)).toBeNull();
    expect((await viewersOf(await rowIdOf("staffA", "DRAFT"))).sort()).toEqual(keysWith("ADMIN").sort());
  });

  it("đã công bố: dòng công gắn đúng người; chỉ Admin mở được, kể cả chính chủ, Kế toán, Giám đốc cũng không", async () => {
    const [admin] = keysWith("ADMIN");
    await upload(admin);
    expect((await publish(admin)).success).toBeTruthy();
    for (const [index, key] of USER_KEYS.entries()) {
      const mine = await getMyTimesheet(ids[key], MONTH);
      expect(mine).toMatchObject({ user_id: ids[key], employee_code: `T${index}` });
      expect(mine!.days[1][0]).toBe(String(index + 1));
    }
    expect(await viewersOf(await rowIdOf("staffA", "PUBLISHED"))).toEqual(keysWith("ADMIN"));
  });

  it("tải lại: bản cũ vẫn hiện tới khi công bố bản mới; xoá thì hết hiện", async () => {
    const [admin] = keysWith("ADMIN");
    await upload(admin);
    await publish(admin);
    const hours = async () => (await getMyTimesheet(ids.staffA, MONTH))?.days[1][0];
    const before = Number(await hours());
    await upload(admin, people(1));
    await upload(admin, people(2));
    expect(Number(await hours())).toBe(before);
    await publish(admin);
    expect(Number(await hours())).toBe(before + 2);
    expect((await getTimesheetSummaries()).map((item) => item.status)).toEqual(["PUBLISHED"]);

    actAs(admin);
    await deleteTimesheetAction(null, form({ id: await sheetId("PUBLISHED") }));
    expect(await hours()).toBeUndefined();
  });

  it("mã đúng mà tên khác: người mang mã đó không thấy công", async () => {
    const [admin] = keysWith("ADMIN");
    const rows = people();
    rows[USER_KEYS.indexOf("staffA")].name = "Người Khác Hẳn";
    await upload(admin, rows);
    expect((await getTimesheetSummaries())[0].issues.map((issue) => issue.kind)).toContain("NAME_MISMATCH");
    await publish(admin);
    expect(await getMyTimesheet(ids.staffA, MONTH)).toBeNull();
  });
});

describe("migration 022", () => {
  const sql = fs.readFileSync("migrations/022_swap_nv318_nv319.sql", "utf8");
  const codes = async () =>
    Object.fromEntries((await pool.query("SELECT split_part(email, '@', 1) AS name, employee_code FROM users WHERE email IN ('duynv@trithucvietbn.com', 'longns@trithucvietbn.com')")).rows.map((row) => [row.name, row.employee_code]));

  it("đổi mã một lần, chạy lại không đổi ngược", async () => {
    await pool.query(
      `INSERT INTO users (email, full_name, role, roles, employee_code) VALUES
         ('duynv@trithucvietbn.com', 'Duy', 'STAFF', '{STAFF}', 'NV318'),
         ('longns@trithucvietbn.com', 'Long', 'STAFF', '{STAFF}', 'NV319')`,
    );
    for (let run = 0; run < 2; run++) {
      await pool.query(sql);
      expect(await codes()).toEqual({ longns: "NV318", duynv: "NV319" });
    }
  });
});
