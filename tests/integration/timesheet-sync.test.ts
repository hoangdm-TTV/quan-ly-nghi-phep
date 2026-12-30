/** Đồng bộ bảng công từ Google Sheet trên DB thật; Google được giả lập qua fetch. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/lib/db/pool";
import { getAttendanceMonths, getAttendanceRow, getCompanyAttendance } from "@/lib/timesheet/attendance";
import { getSafeUserById } from "@/lib/db/queries/users";
import { parseSheetFileId } from "@/lib/timesheet/google-sheet";
import {
  applySectionToPositionAction, publishTimesheetAction, saveTimesheetSyncAction, syncTimesheetNowAction, uploadTimesheetAction,
} from "@/lib/timesheet/actions";
import { getMyTimesheet, getTimesheetSummaries } from "@/lib/timesheet/queries";
import { getTimesheetSync, runScheduledTimesheetSync, saveTimesheetSync } from "@/lib/timesheet/sync";
import { getPositionGaps } from "@/lib/timesheet/position-gaps";
import { getOutings } from "@/lib/timesheet/outings";
import { getSheetDeductions, getSheetTabRows, getSheetTabs } from "@/lib/timesheet/tabs";
import { timesheetFile, type SheetPerson } from "../unit/timesheet-workbook";
import { USER_KEYS, actAs, createWorld, form, ids, type UserKey } from "./support/world";

const clock = vi.hoisted(() => ({ today: "2026-11-20" }));
vi.mock("@/lib/dashboard/date-filter", async (original) => ({
  ...(await original<typeof import("@/lib/dashboard/date-filter")>()),
  getVietnamCurrentDate: () => clock.today,
}));

const FILE_ID = "file-id-kiem-thu-1234567890";
const LINK = `https://docs.google.com/spreadsheets/d/${FILE_ID}/edit?gid=1#gid=1`;
const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const google: { file: Buffer; status: number; type: string; urls: string[] } = {
  file: Buffer.alloc(0), status: 200, type: XLSX_TYPE, urls: [],
};

const people = (hours: number, count: number = USER_KEYS.length): SheetPerson[] =>
  USER_KEYS.slice(0, count).map((key, index) => ({ code: `T${index}`, name: key, days: { 2: [hours] } }));
const usersWith = async (role: string) => {
  const found = await pool.query("SELECT id FROM users WHERE $1 = ANY(roles)", [role]);
  return USER_KEYS.filter((key) => found.rows.some((row) => row.id === ids[key]));
};
const hours = async (key: UserKey = USER_KEYS[0]) => (await getMyTimesheet(ids[key], "2026-11"))?.days[1][0];
const setSync = (sql: string) => pool.query(`UPDATE timesheet_sync SET ${sql}`);
/** Bật đồng bộ và coi như đã tới giờ, hôm nay chưa chạy. */
async function makeDue() {
  await saveTimesheetSync({ enabled: true, fileId: FILE_ID, runTime: "00:00" }, ids[USER_KEYS[0]]);
  await setSync("last_run_date = NULL");
}

beforeAll(async () => {
  await createWorld();
  for (const [index, key] of USER_KEYS.entries()) {
    await pool.query("UPDATE users SET employee_code = $1 WHERE id = $2", [`T${index}`, ids[key]]);
  }
});
beforeEach(async () => {
  clock.today = "2026-11-20";
  Object.assign(google, { file: timesheetFile(people(8)), status: 200, type: XLSX_TYPE, urls: [] });
  vi.stubGlobal("fetch", vi.fn(async (url: string) => {
    google.urls.push(url);
    return new Response(new Uint8Array(google.file), {
      status: google.status,
      headers: {
        "content-type": google.type,
        "content-disposition": "attachment; filename=\"x.xlsx\"; filename*=UTF-8''B%E1%BA%A3ng%20c%C3%B4ng.xlsx",
      },
    });
  }));
  await pool.query("DELETE FROM timesheets");
  await pool.query("DELETE FROM sheet_tabs");
  await pool.query("DELETE FROM attendance_rows");
  await pool.query("DELETE FROM notifications");
  await setSync("enabled = FALSE, file_id = NULL, last_run_date = NULL, attempts = 0, last_status = NULL, last_run_at = NULL");
});
afterAll(async () => {
  vi.unstubAllGlobals();
  await pool.end();
});

describe("cài đặt", () => {
  it("chỉ Admin đổi được link, giờ và bấm đồng bộ", async () => {
    const [admin] = await usersWith("ADMIN");
    const settings = () => form({ link: LINK, runTime: "17:30", enabled: "true" });
    for (const key of USER_KEYS.filter((user) => user !== admin)) {
      actAs(key);
      expect((await saveTimesheetSyncAction(null, settings())).error).toContain("không có quyền");
    }
    actAs(admin);
    expect((await saveTimesheetSyncAction(null, settings())).success).toContain("17:30");
    expect(await getTimesheetSync()).toMatchObject({ enabled: true, file_id: FILE_ID, run_time: "17:30" });
    expect((await saveTimesheetSyncAction(null, form({ link: "abc", runTime: "17:30" }))).error).toContain("không hợp lệ");
    expect((await saveTimesheetSyncAction(null, form({ link: LINK, runTime: "25:00" }))).error).toContain("Giờ");
    expect((await saveTimesheetSyncAction(null, form({ link: "", runTime: "08:00", enabled: "true" }))).error).toContain("link");

    for (const key of USER_KEYS.filter((user) => user !== admin)) {
      actAs(key);
      expect((await syncTimesheetNowAction()).error).toContain("không có quyền");
    }
    expect(google.urls).toEqual([]);
    actAs(admin);
    expect((await syncTimesheetNowAction()).success).toContain("Tháng 11/2026");
  });

  it("nhận link Google Sheet hoặc id, từ chối thứ khác", () => {
    expect([LINK, FILE_ID, "https://vi-du.vn/x", "../../token", ""].map(parseSheetFileId)).toEqual([FILE_ID, FILE_ID, null, null, null]);
  });
});

describe("đồng bộ", () => {
  it("nhân viên thấy ngay dạng tạm tính, lần sau thay lần trước", async () => {
    await makeDue();
    expect(await runScheduledTimesheetSync()).toMatchObject({ status: "OK" });
    expect(await getMyTimesheet(ids[USER_KEYS[0]], "2026-11")).toMatchObject({ status: "PROVISIONAL" });
    google.file = timesheetFile(people(6));
    await setSync("last_run_date = last_run_date - 1");
    await runScheduledTimesheetSync();
    expect(await hours()).toBe("6");
    expect(await getTimesheetSummaries()).toHaveLength(1);
  });

  it("tải đúng file đã cài qua link, giữ tên file tiếng Việt", async () => {
    await makeDue();
    await runScheduledTimesheetSync();
    expect(google.urls).toEqual([`https://docs.google.com/spreadsheets/d/${FILE_ID}/export?format=xlsx`]);
    expect((await pool.query("SELECT file_name FROM timesheets")).rows).toEqual([{ file_name: "Bảng công.xlsx" }]);
  });

  it("đã chốt thì không đồng bộ đè lên; chốt thay cả bản tạm tính", async () => {
    const [admin] = await usersWith("ADMIN");
    await makeDue();
    await runScheduledTimesheetSync();
    actAs(admin);
    const file = new File([new Uint8Array(timesheetFile(people(7)))], "cong.xlsx");
    await uploadTimesheetAction(null, form({ month: "2026-11", file }));
    expect(await hours()).toBe("8");
    const draft = (await getTimesheetSummaries()).find((item) => item.status === "DRAFT")!;
    expect((await publishTimesheetAction(null, form({ id: draft.id }))).success).toBeTruthy();
    expect((await syncTimesheetNowAction()).success).toContain("đã chốt");
    expect(await hours()).toBe("7");
    expect((await getTimesheetSummaries()).map((item) => item.status)).toEqual(["PUBLISHED"]);
  });

  it("chốt thẳng bản tạm tính", async () => {
    await makeDue();
    await runScheduledTimesheetSync();
    actAs((await usersWith("ADMIN"))[0]);
    await publishTimesheetAction(null, form({ id: (await getTimesheetSummaries())[0].id }));
    expect(await getMyTimesheet(ids[USER_KEYS[0]], "2026-11")).toMatchObject({ status: "PUBLISHED" });
  });

  it("sang tháng mới: tháng trước chưa chốt vẫn được cập nhật; chưa có sheet mới thì mấy ngày đầu chưa báo lỗi", async () => {
    await makeDue();
    await runScheduledTimesheetSync();
    google.file = timesheetFile(people(5));
    clock.today = "2026-12-02";
    await setSync("last_run_date = NULL");
    expect(await runScheduledTimesheetSync()).toMatchObject({ status: "OK" });
    expect(await hours()).toBe("5");
    clock.today = "2026-12-04";
    await setSync("last_run_date = NULL");
    expect(await runScheduledTimesheetSync()).toMatchObject({ status: "ERROR" });
  });

  it("file sai hoặc mất quá nửa số người: giữ bản cũ và báo Admin", async () => {
    await makeDue();
    await runScheduledTimesheetSync();
    for (const broken of [timesheetFile(people(1), { firstWeekday: 3 }), timesheetFile(people(1, 2))]) {
      await pool.query("DELETE FROM notifications");
      google.file = broken;
      await setSync("last_run_date = NULL");
      expect(await runScheduledTimesheetSync()).toMatchObject({ status: "ERROR" });
      expect(await hours()).toBe("8");
      const notified = (await pool.query("SELECT user_id FROM notifications")).rows.map((row) => row.user_id);
      expect(notified.sort()).toEqual((await usersWith("ADMIN")).map((key) => ids[key]).sort());
    }
  });

  it("giữ giờ chấm công sau khi file đổi sang số công, kể cả tháng đã chốt; chỉ Admin mở được", async () => {
    const at = (time: number) => time / 24;
    const day = async () => (await getCompanyAttendance("2026-11"))[0].days![1];
    google.file = timesheetFile(people(at(7.3)));
    await makeDue();
    await runScheduledTimesheetSync();
    expect(await day()).toEqual(["07:18", "", "", ""]);
    const { id } = (await getCompanyAttendance("2026-11"))[0];

    const totals = [1, 8, 0, 0, 0, 0, 0, 0, 0];
    google.file = timesheetFile(people(8).map((person) => ({ ...person, totals })));
    await setSync("last_run_date = NULL");
    await runScheduledTimesheetSync();
    expect(await hours()).toBe("8");
    expect(await day()).toEqual(["07:18", "", "", ""]);

    await pool.query("UPDATE timesheets SET status = 'PUBLISHED'");
    google.file = timesheetFile(people(at(7.5)));
    await setSync("last_run_date = NULL");
    await runScheduledTimesheetSync();
    expect(await hours()).toBe("8");
    expect(await day()).toEqual(["07:30", "", "", ""]);

    // Id không đổi qua các lần đồng bộ nên link chi tiết vẫn mở được.
    const viewers = [];
    for (const key of USER_KEYS) if (await getAttendanceRow((await getSafeUserById(ids[key]))!, id)) viewers.push(key);
    expect(viewers).toEqual(await usersWith("ADMIN"));
  });

  it("đơn ra ngoài đã duyệt: việc công theo đơn hoặc tới lúc về muộn, việc riêng theo giờ đã xác nhận", async () => {
    const [user, other] = USER_KEYS;
    const add = (key: UserKey, date: string, status: string, kind = "OUTING", reason = "WORK", returnAt: string | null = null) =>
      pool.query(
        `INSERT INTO out_office_requests
           (employee_id, request_date, start_time, end_time, estimated_hours, reason, request_kind, reason_type, status, actual_return_at)
         VALUES ($1, $2, '13:30', '16:00', 2.5, 'Gặp khách', $3, $4, $5, $6)`,
        [ids[key], date, kind, reason, status, returnAt],
      );
    await pool.query("DELETE FROM out_office_requests");
    await add(user, "2026-11-02", "APPROVED");
    await add(user, "2026-11-03", "COMPLETED", "OUTING", "WORK", "2026-11-03T17:15:00+07:00");
    // Về sớm hơn đơn, hoặc xác nhận về vào hôm sau: vẫn theo giờ trong đơn.
    await add(user, "2026-11-04", "COMPLETED", "OUTING", "WORK", "2026-11-04T15:00:00+07:00");
    await add(user, "2026-11-05", "COMPLETED", "OUTING", "WORK", "2026-11-06T08:00:00+07:00");
    for (const status of ["PENDING", "REJECTED", "CANCELLED"]) await add(user, "2026-11-10", status);
    await add(user, "2026-11-11", "COMPLETED", "OUTING", "PERSONAL");
    await add(user, "2026-11-14", "COMPLETED", "OUTING", "PERSONAL", "2026-11-14T15:20:00+07:00");
    await pool.query("UPDATE out_office_requests SET actual_departure_at = '2026-11-14T13:40:00+07:00' WHERE request_date = '2026-11-14'");
    await add(user, "2026-11-12", "RECORDED", "LATE_ARRIVAL", "NOT_APPLICABLE");
    await add(user, "2026-11-13", "COMPLETED", "EARLY_DEPARTURE", "NOT_APPLICABLE", "2026-11-13T17:15:00+07:00");
    await add(user, "2026-12-01", "APPROVED");
    await add(other, "2026-11-02", "APPROVED");

    const all = await getOutings("2026-11");
    expect([...all.keys()].sort()).toEqual([ids[user], ids[other]].sort());
    expect([...all.get(ids[user])!].sort(([a], [b]) => a - b)).toEqual([
      [2, { work: [[810, 960]], personal: [] }],
      [3, { work: [[810, 1035]], personal: [] }],
      [4, { work: [[810, 960]], personal: [] }],
      [5, { work: [[810, 960]], personal: [] }],
      [11, { work: [], personal: [[810, 960]] }],
      [14, { work: [], personal: [[820, 920]] }],
    ]);
    expect([...(await getOutings("2026-11", ids[other])).keys()]).toEqual([ids[other]]);
    await pool.query("DELETE FROM out_office_requests");
  });

  it("tháng đã toàn số công thì không tạo dữ liệu chấm công; tải tay file cũ còn giờ thì lấy lại được", async () => {
    await makeDue();
    await runScheduledTimesheetSync();
    expect(await getAttendanceMonths()).toEqual([]);
    actAs((await usersWith("ADMIN"))[0]);
    const file = new File([new Uint8Array(timesheetFile(people(7.3 / 24)))], "cu.xlsx");
    expect((await uploadTimesheetAction(null, form({ month: "2026-11", file }))).success).toBeTruthy();
    expect((await getAttendanceMonths()).map((item) => item.month)).toEqual(["2026-11"]);
    expect(await hours()).toBe("8");
  });

  it("lưu nguyên mọi sheet, lần sau thay lần trước; file hỏng thì giữ bản cũ", async () => {
    google.file = timesheetFile(people(8), { extraSheets: ["Bảo vệ", "Lễ tân"] });
    await makeDue();
    expect((await runScheduledTimesheetSync())!.message).toContain("Đã đọc 3 sheet");
    expect((await getSheetTabs()).map((tab) => tab.name)).toEqual(["Bảo vệ", "Lễ tân", "Tháng 11.2026"]);
    expect(await getSheetTabRows("Bảo vệ")).toEqual([{ n: 1, cells: ["Không đọc"] }]);

    google.file = timesheetFile(people(8), { extraSheets: ["Lễ tân"] });
    await setSync("last_run_date = NULL");
    await runScheduledTimesheetSync();
    google.file = Buffer.from("PK hỏng");
    await setSync("last_run_date = NULL");
    expect(await runScheduledTimesheetSync()).toMatchObject({ status: "ERROR" });
    expect((await getSheetTabs()).map((tab) => tab.name)).toEqual(["Lễ tân", "Tháng 11.2026"]);
    expect(await hours()).toBe("8");
  });

  it("đọc số tiếng bị trừ từ các sheet chấm theo tiếng đã đồng bộ, ghép theo tên", async () => {
    const people = [{ id: "a", employee_name: "Nguyễn Thái Nam" }, { id: "b", employee_name: "Mai Thị Hoàn" }];
    expect(await getSheetDeductions(people, "2026-11")).toEqual(new Map());
    const add = (position: number, name: string, person: string, deducted: string) =>
      pool.query("INSERT INTO sheet_tabs (position, name, hidden, rows) VALUES ($1, $2, FALSE, $3::jsonb)", [
        position, name,
        JSON.stringify([["STT", "Họ tên", "02/11/2026", "Số tiếng bị trừ"], ["1", person, "", deducted]]
          .map((cells, index) => ({ n: index + 1, cells }))),
      ]);
    await add(0, "Check theo tiếng", "Nguyễn Thái Nam", "0");
    await add(1, "Bảo vệ", "Nguyễn Thái Nam", "2");
    await add(2, "Dự án", "Mai Thị Hoàn", "3");
    expect(await getSheetDeductions(people, "2026-11")).toEqual(new Map([["a", new Map([[2, { hours: 2, source: "SHEET" }]])]]));
    expect(await getSheetDeductions(people, "2026-12")).toEqual(new Map());
  });

  it("đồng bộ cả tháng cũ có trong file; tháng cũ sai không thành lỗi; chưa tới tháng thì bỏ qua", async () => {
    clock.today = "2026-12-02";
    await makeDue();
    expect(await runScheduledTimesheetSync()).toMatchObject({ status: "OK" });
    expect(await hours()).toBe("8");
    await pool.query("UPDATE timesheets SET status = 'PUBLISHED'");
    google.file = timesheetFile(people(3));
    await setSync("last_run_date = NULL");
    expect((await runScheduledTimesheetSync())!.message).toContain("Tháng 11/2026 đã chốt");
    expect(await hours()).toBe("8");

    await pool.query("DELETE FROM timesheets");
    google.file = timesheetFile(people(8), { firstWeekday: 3 });
    await setSync("last_run_date = NULL");
    const result = await runScheduledTimesheetSync();
    expect(result).toMatchObject({ status: "OK" });
    expect(result!.message).toContain("Ngày 1 trong file");

    clock.today = "2026-10-02";
    google.file = timesheetFile(people(8));
    await setSync("last_run_date = NULL");
    await runScheduledTimesheetSync();
    expect(await getTimesheetSummaries()).toEqual([]);
  });

  it("Chức vụ khác Bộ phận: chỉ báo chỗ lệch mới cho Admin, không tự sửa bên nào", async () => {
    const [first, second] = USER_KEYS;
    const [admin] = await usersWith("ADMIN");
    const positions = async () => (await pool.query("SELECT id, position FROM users ORDER BY id")).rows;
    const saved = await positions();
    const notices = async () => (await pool.query(
      "SELECT user_id, body FROM notifications WHERE title LIKE '%Chức vụ khác Bộ phận' ORDER BY created_at",
    )).rows;
    const syncWith = async (changes: Partial<Record<UserKey, string>>) => {
      google.file = timesheetFile(people(8).map((person) => ({ ...person, section: changes[person.name as UserKey] })));
      await makeDue();
      expect(await runScheduledTimesheetSync()).toMatchObject({ status: "OK" });
    };
    try {
      await pool.query("UPDATE users SET position = 'Dịch vụ'");
      await syncWith({ [first]: "DỊCH  VỤ" });
      expect(await getPositionGaps()).toEqual([]);
      expect(await notices()).toEqual([]);

      await syncWith({ [second]: "Quản lý" });
      expect(await getPositionGaps()).toMatchObject([
        { user_id: ids[second], position: "Dịch vụ", section: "Quản lý", month: "2026-11" },
      ]);
      expect(await notices()).toEqual([{ user_id: ids[admin], body: expect.stringContaining("bảng công: Quản lý") }]);
      expect((await positions()).every((row) => row.position === "Dịch vụ")).toBe(true);

      // Hôm sau vẫn lệch như cũ thì không nhắc lại.
      await syncWith({ [second]: "Quản lý" });
      expect(await notices()).toHaveLength(1);

      await pool.query("UPDATE users SET position = 'quản lý' WHERE id = $1", [ids[second]]);
      expect(await getPositionGaps()).toEqual([]);
    } finally {
      for (const row of saved) await pool.query("UPDATE users SET position = $1 WHERE id = $2", [row.position, row.id]);
    }
  });

  it("đổi Chức vụ theo Bộ phận: chỉ Admin, chỉ người được chọn và còn lệch như lúc xem, có nhật ký", async () => {
    const [first, second, third] = USER_KEYS;
    const [admin] = await usersWith("ADMIN");
    const saved = (await pool.query("SELECT id, position FROM users")).rows;
    const positionOf = async (key: UserKey) =>
      (await pool.query("SELECT position FROM users WHERE id = $1", [ids[key]])).rows[0].position;
    const request = (section: string, ...keys: UserKey[]) => {
      const data = form({ position: "Nhân viên", section });
      for (const key of keys) data.append("userId", ids[key]);
      return data;
    };
    try {
      await pool.query("UPDATE users SET position = 'Nhân viên'");
      google.file = timesheetFile(people(8).map((person) => ({ ...person, section: "Quản lý" })));
      await makeDue();
      await runScheduledTimesheetSync();

      for (const key of USER_KEYS.filter((item) => item !== admin)) {
        actAs(key);
        expect((await applySectionToPositionAction(null, request("Quản lý", first))).error).toContain("không có quyền");
      }
      actAs(admin);
      expect((await applySectionToPositionAction(null, request("Quản lý"))).error).toContain("ít nhất một người");
      expect((await applySectionToPositionAction(null, request("Tên khác", first))).error).toContain("vừa thay đổi");
      expect(await positionOf(first)).toBe("Nhân viên");

      // Người thứ hai vừa được sửa riêng: giữ nguyên, không ghi đè.
      await pool.query("UPDATE users SET position = 'Trưởng phòng' WHERE id = $1", [ids[second]]);
      const result = await applySectionToPositionAction(null, request("Quản lý", first, second));
      expect(result.success).toContain("1 người thành “Quản lý”. Bỏ qua 1 người");
      expect([await positionOf(first), await positionOf(second), await positionOf(third)])
        .toEqual(["Quản lý", "Trưởng phòng", "Nhân viên"]);
      const audit = await pool.query(
        "SELECT actor_id, before_data, after_data FROM audit_logs WHERE entity_id = $1 AND action = 'UPDATE_EMPLOYEE'", [ids[first]],
      );
      expect(audit.rows).toEqual([
        { actor_id: ids[admin], before_data: { position: "Nhân viên" }, after_data: { position: "Quản lý" } },
      ]);
    } finally {
      for (const row of saved) await pool.query("UPDATE users SET position = $1 WHERE id = $2", [row.position, row.id]);
    }
  });

  it("file bị tắt chia sẻ hoặc bị xoá: báo lý do, giữ bản cũ, không thử lại", async () => {
    await makeDue();
    await runScheduledTimesheetSync();
    // Google chuyển sang trang đăng nhập (mã 200) hoặc trả 401/404.
    for (const [status, type, reason] of [
      [200, "text/html; charset=utf-8", "không cho đọc file qua link"],
      [401, "text/html; charset=utf-8", "không cho đọc file qua link"],
      [404, "text/html; charset=utf-8", "Không tìm thấy file"],
    ] as const) {
      Object.assign(google, { status, type });
      await setSync("last_run_date = NULL");
      const result = await runScheduledTimesheetSync();
      expect(result).toMatchObject({ status: "ERROR" });
      expect(result!.message).toContain(reason);
      expect(await hours()).toBe("8");
    }
  });
});

describe("lịch chạy", () => {
  it("tắt, hoặc chưa tới giờ, hoặc hôm nay đã chạy → không chạy; gọi cùng lúc chỉ một nơi chạy", async () => {
    await makeDue();
    await setSync("enabled = FALSE");
    expect(await runScheduledTimesheetSync()).toBeNull();
    // 24:00 luôn ở phía trước giờ hiện tại.
    await setSync("enabled = TRUE, run_time = '24:00'");
    expect(await runScheduledTimesheetSync()).toBeNull();
    await setSync("run_time = '00:00'");
    const runs = await Promise.all([runScheduledTimesheetSync(), runScheduledTimesheetSync()]);
    expect(runs.filter(Boolean)).toHaveLength(1);
    expect(await runScheduledTimesheetSync()).toBeNull();
  });

  it("lưu giờ đã qua thì đợi ngày mai", async () => {
    await saveTimesheetSync({ enabled: true, fileId: FILE_ID, runTime: "00:00" }, ids[USER_KEYS[0]]);
    expect(await runScheduledTimesheetSync()).toBeNull();
  });

  it("Google bận: thử lại sau 10 phút, tối đa 3 lần rồi mới báo", async () => {
    await makeDue();
    google.status = 503;
    const notifications = async () => (await pool.query("SELECT 1 FROM notifications")).rows.length;
    for (let attempt = 1; attempt <= 3; attempt++) {
      expect(await runScheduledTimesheetSync()).toMatchObject({ status: "RETRY" });
      expect(await runScheduledTimesheetSync()).toBeNull();
      expect((await notifications()) > 0).toBe(attempt === 3);
      await setSync("last_run_at = NOW() - INTERVAL '11 minutes'");
    }
    expect(await runScheduledTimesheetSync()).toBeNull();
  });
});
