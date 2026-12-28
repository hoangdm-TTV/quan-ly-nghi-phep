/** Đồng bộ bảng công từ Google Sheet trên DB thật; Google được giả lập qua fetch. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/lib/db/pool";
import { getAttendanceMonths, getAttendanceRow, getCompanyAttendance } from "@/lib/timesheet/attendance";
import { getSafeUserById } from "@/lib/db/queries/users";
import { parseSheetFileId } from "@/lib/timesheet/google-sheet";
import {
  publishTimesheetAction, saveTimesheetSyncAction, syncTimesheetNowAction, uploadTimesheetAction,
} from "@/lib/timesheet/actions";
import { getMyTimesheet, getTimesheetSummaries } from "@/lib/timesheet/queries";
import { getTimesheetSync, runScheduledTimesheetSync, saveTimesheetSync } from "@/lib/timesheet/sync";
import { getSheetTabRows, getSheetTabs } from "@/lib/timesheet/tabs";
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
