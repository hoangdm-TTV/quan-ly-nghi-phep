import { NextRequest } from "next/server";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import * as XLSX from "xlsx";
import { POST } from "@/app/api/activity/route";
import { GET as exportExcel } from "@/app/api/admin/behavior/export/route";
import { getActivityUsage, purgeOldActivityDays } from "@/lib/activity/store";
import {
  getApproverStats,
  getBehaviorEmployees,
  getAttendanceCoverage,
  getEmployeeRecords,
  getEmployeeSignals,
  getOverdueRequests,
  getSignalSummaries,
  type ApproverFilter,
} from "@/lib/behavior/queries";
import {
  addBehaviorNoteAction,
  deleteBehaviorNoteAction,
  resetBehaviorSettingsAction,
  reviewBehaviorNoteAction,
  saveBehaviorSettingsAction,
  setAttendanceExemptionAction,
} from "@/lib/behavior/actions";
import { sendMonthlySummary, summaryMonthDue } from "@/lib/behavior/monthly-summary";
import { getDueReviews, getEmployeeNotes } from "@/lib/behavior/notes-store";
import { DEFAULT_BEHAVIOR_SETTINGS, type BehaviorSettings } from "@/lib/behavior/settings";
import { getBehaviorSettings } from "@/lib/behavior/settings-store";
import { SCORED_SIGNALS } from "@/lib/behavior/signals";
import { pool } from "@/lib/db/pool";
import { UNASSIGNED_FILTER } from "@/lib/employees/filters";
import { actAs, createWorld, form, ids, newLeave, newOutOffice, type UserKey } from "./support/world";

const SETTINGS = DEFAULT_BEHAVIOR_SETTINGS;
const FROM = "2026-03-01";
const TO = "2026-03-31";
/** Thứ Tư, không sát Chủ nhật. */
const DAY = "2026-03-11";
const at = (time: string, day = DAY) => `${day} ${time}+07`;

const outing = (owner: UserKey, returnedAt: string, extra: Record<string, unknown> = {}) =>
  newOutOffice(owner, {
    request_date: DAY,
    status: "COMPLETED",
    reason_type: "PERSONAL",
    actual_departure_at: at("09:00"),
    actual_return_at: at(returnedAt),
    ...extra,
  });

const change = (type: string, id: string, actor: UserKey, action: string, time: string) =>
  pool.query(
    `INSERT INTO request_change_history (request_type, request_id, actor_id, action, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [type, id, ids[actor], action, time],
  );
const decide = (type: string, id: string, approver: UserKey, action: string, time: string) =>
  pool.query(
    `INSERT INTO approval_history (request_type, request_id, approver_id, action, created_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [type, id, ids[approver], action, time],
  );
const kindsOf = async (owner: UserKey) =>
  (await getEmployeeSignals(ids[owner], FROM, TO, SETTINGS)).map(({ kind }) => kind).sort();

beforeAll(createWorld);
beforeEach(async () => {
  await pool.query(
    `TRUNCATE leave_requests, out_office_requests, approval_history, request_change_history,
              leave_notice_exceptions, holidays, user_activity_days, attendance_rows, notifications,
              behavior_settings, behavior_attendance_exemptions, behavior_notes, behavior_monthly_summaries CASCADE`,
  );
});

describe("dấu hiệu của nhân viên", () => {
  it("đi muộn, về sớm: chỉ đơn được ghi nhận/duyệt và nằm trong kỳ", async () => {
    const early = { request_kind: "EARLY_DEPARTURE", reason_type: "NOT_APPLICABLE", request_date: DAY };
    const late = { ...early, request_kind: "LATE_ARRIVAL" };
    await newOutOffice("staffA", { ...late, status: "RECORDED" });
    await newOutOffice("staffA", { ...early, status: "COMPLETED" });
    await newOutOffice("staffA", { ...early, status: "PENDING" });
    await newOutOffice("staffA", { ...late, status: "CANCELLED" });
    await newOutOffice("staffA", { ...late, status: "RECORDED", request_date: "2026-04-01" });
    // Chủ nhật và ngày lễ không tính.
    await pool.query("INSERT INTO holidays (name, start_date, end_date) VALUES ('Lễ', '2026-03-12', '2026-03-12')");
    await newOutOffice("staffA", { ...late, status: "RECORDED", request_date: "2026-03-08" });
    await newOutOffice("staffA", { ...early, status: "COMPLETED", request_date: "2026-03-08" });
    await newOutOffice("staffA", { ...late, status: "RECORDED", request_date: "2026-03-12" });
    expect(await kindsOf("staffA")).toEqual(["EARLY_DEPARTURE", "LATE_ARRIVAL"]);
  });

  it("về trễ: chỉ việc riêng, tối đa 18:00", async () => {
    await outing("staffA", "10:25");
    await outing("staffA", "10:00");
    await outing("staffA", "18:30");
    await outing("staffA", "11:00", { reason_type: "WORK" });
    // Nhập nhầm 12:09 trưa thành 00:09: không phải về trễ 12 giờ.
    await outing("staffA", "13:24", { start_time: "00:09", end_time: "01:09" });
    expect(await getEmployeeSignals(ids.staffA, FROM, TO, SETTINGS)).toMatchObject([{ kind: "LATE_RETURN", minutes: 25, day: DAY }]);
  });

  it("ảnh xác nhận về: thiếu giờ chụp hoặc lệch quá 30 phút", async () => {
    const photo = { return_method: "PHOTO" };
    await outing("staffA", "09:50", photo);
    await outing("staffA", "09:50", { ...photo, return_photo_taken_at: at("09:10") });
    await outing("staffA", "09:50", { ...photo, return_photo_taken_at: at("09:45") });
    expect(await kindsOf("staffA")).toEqual(["PHOTO_ISSUE", "PHOTO_ISSUE"]);
  });

  it("xin nghỉ gấp: ngoại lệ đã dùng cho đơn còn hiệu lực", async () => {
    for (const status of ["COMPLETED", "REJECTED"]) {
      const id = await newLeave("staffA", { status, start_date: DAY, end_date: DAY });
      await pool.query(
        `INSERT INTO leave_notice_exceptions
           (employee_id, leave_start_date, granted_by, created_at, expires_at, used_at, used_request_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [ids.staffA, DAY, ids.director, at("08:00"), at("23:00"), at("09:00"), id],
      );
    }
    expect(await kindsOf("staffA")).toEqual(["SHORT_NOTICE"]);
  });

  it("hủy: chỉ khi chính chủ đơn hủy; sửa: một dấu hiệu từ lần sửa thứ hai; từ chối: mỗi lần một dấu hiệu", async () => {
    const own = await newOutOffice("staffA", { status: "CANCELLED" });
    await change("OUT_OFFICE", own, "staffA", "CANCELLED", at("08:00"));
    const byAccountant = await newLeave("staffA", { status: "CANCELLED" });
    await change("LEAVE", byAccountant, "accountant", "CANCELLED", at("08:00"));

    const editedOnce = await newLeave("staffA");
    await change("LEAVE", editedOnce, "staffA", "UPDATED", at("08:00"));
    const editedOften = await newLeave("staffA");
    for (const time of ["08:00", "09:00", "10:00"]) {
      await change("LEAVE", editedOften, "staffA", "UPDATED", at(time));
    }
    const rejected = await newLeave("staffA", { status: "REJECTED" });
    await decide("LEAVE", rejected, "managerA", "REJECTED", at("08:00"));
    expect(await kindsOf("staffA")).toEqual(["CANCELLED", "EDITED", "REJECTED"]);
  });

  it("ranh giới ngày theo giờ Việt Nam", async () => {
    const id = await newLeave("staffA", { status: "REJECTED" });
    await decide("LEAVE", id, "managerA", "REJECTED", at("00:30", FROM));
    await decide("LEAVE", id, "managerA", "REJECTED", at("23:30", TO));
    await decide("LEAVE", id, "managerA", "REJECTED", at("00:30", "2026-04-01"));
    expect((await getEmployeeSignals(ids.staffA, FROM, TO, SETTINGS)).map(({ day }) => day)).toEqual([TO, FROM]);
  });

  it("nghỉ sát Chủ nhật/ngày lễ là tham khảo; nghỉ buổi chiều Thứ Hai thì không sát", async () => {
    const done = { status: "COMPLETED" };
    await pool.query("INSERT INTO holidays (name, start_date, end_date) VALUES ('Lễ', '2026-03-19', '2026-03-19')");
    await newLeave("staffA", { ...done, start_date: "2026-03-09", end_date: "2026-03-09" });
    await newLeave("staffA", { ...done, start_date: "2026-03-18", end_date: "2026-03-18" });
    await newLeave("staffA", { ...done, start_date: "2026-03-02", end_date: "2026-03-02", start_day_part: "AFTERNOON" });
    await newLeave("staffA", { ...done, start_date: DAY, end_date: DAY });
    expect(await kindsOf("staffA")).toEqual(["NEAR_DAY_OFF", "NEAR_DAY_OFF"]);
  });

  it("gom theo người, tách kỳ này và kỳ trước, bỏ những ngày nằm giữa hai kỳ", async () => {
    const late = { request_kind: "LATE_ARRIVAL", reason_type: "NOT_APPLICABLE", status: "RECORDED" };
    for (const day of ["2026-03-02", "2026-03-03", "2026-03-04", "2026-02-05", "2026-02-20"]) {
      await newOutOffice("staffA", { ...late, request_date: day });
    }
    await newOutOffice("staffB", { ...late, request_date: "2026-03-03" });
    const { current, previous } = await getSignalSummaries({
      fromDate: "2026-03-01",
      toDate: "2026-03-10",
      previousFrom: "2026-02-01",
      previousTo: "2026-02-10",
    }, SETTINGS);
    expect(current.get(ids.staffA)).toMatchObject({ level: "WATCH", total: 3 });
    expect(current.get(ids.staffB)).toMatchObject({ level: "NORMAL", total: 1 });
    expect(previous.get(ids.staffA)?.total).toBe(1);
    expect(previous.has(ids.staffB)).toBe(false);
  });

  it("tuần vắt qua hai tháng đếm chung, kỳ dài thì lấy tháng nhiều nhất", async () => {
    const late = { request_kind: "LATE_ARRIVAL", reason_type: "NOT_APPLICABLE", status: "RECORDED" };
    for (const day of ["2026-03-30", "2026-03-31", "2026-04-01"]) {
      await newOutOffice("staffA", { ...late, request_date: day });
    }
    const levelIn = async (fromDate: string, toDate: string) =>
      (await getSignalSummaries({ fromDate, toDate, previousFrom: "2025-01-01", previousTo: "2025-01-02" }, SETTINGS)).current.get(
        ids.staffA,
      );
    expect(await levelIn("2026-03-30", "2026-04-05")).toMatchObject({ level: "WATCH", total: 3 });
    expect(await levelIn("2026-01-01", "2026-12-31")).toMatchObject({ level: "NORMAL", total: 3 });
  });
});

describe("người duyệt", () => {
  it("cấp 2 chỉ chịu thời gian từ lúc cấp 1 duyệt xong; sửa đơn thì tính lại từ lúc sửa", async () => {
    const twoLevels = await newLeave("staffA", { created_at: at("08:00", "2026-03-02") });
    await decide("LEAVE", twoLevels, "managerA", "APPROVED_LEAD", at("08:00", "2026-03-04"));
    await decide("LEAVE", twoLevels, "director", "APPROVED_DIRECTOR", at("10:00", "2026-03-04"));
    const edited = await newOutOffice("staffB", { created_at: at("08:00", "2026-03-02") });
    await change("OUT_OFFICE", edited, "staffB", "UPDATED", at("08:00", "2026-03-05"));
    await decide("OUT_OFFICE", edited, "managerB", "REJECTED", at("09:00", "2026-03-05"));

    const names = async (filter: ApproverFilter) =>
      (await getApproverStats(FROM, TO, filter)).map(({ full_name }) => full_name);
    expect(await names({ employeeId: ids.director })).toEqual(["director"]);
    expect(await names({ departmentId: UNASSIGNED_FILTER })).toEqual(["director"]);
    const deptA = (await pool.query("SELECT department_id FROM users WHERE id = $1", [ids.managerA])).rows[0].department_id;
    expect(await names({ departmentId: deptA })).toEqual(["managerA"]);

    const stats = await getApproverStats(FROM, TO);
    expect(stats.map(({ full_name, handled, rejected, overdue, median_hours }) => ({
      full_name, handled, rejected, overdue, median_hours: Math.round(median_hours),
    }))).toEqual([
      { full_name: "managerA", handled: 1, rejected: 0, overdue: 1, median_hours: 48 },
      { full_name: "director", handled: 1, rejected: 0, overdue: 0, median_hours: 2 },
      { full_name: "managerB", handled: 1, rejected: 1, overdue: 0, median_hours: 1 },
    ]);
  });

  it("đơn chờ quá 24 giờ kèm người đang giữ đơn", async () => {
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    await newLeave("staffA", { updated_at: hoursAgo(72) });
    await newLeave("staffB", { updated_at: hoursAgo(48), status: "APPROVED_BY_LEAD" });
    await newOutOffice("staffB", { updated_at: hoursAgo(30) });
    await newOutOffice("staffB", { updated_at: hoursAgo(2) });
    await newLeave("staffA", { updated_at: hoursAgo(99), status: "COMPLETED" });
    const { total, items } = await getOverdueRequests();
    expect(total).toBe(3);
    expect(items.map(({ waiting_for }) => waiting_for)).toEqual(["managerA", "Giám đốc", "managerB"]);

    const waitingFor = async (filter: ApproverFilter) =>
      (await getOverdueRequests(filter)).items.map(({ waiting_for }) => waiting_for);
    expect(await waitingFor({ employeeId: ids.managerA })).toEqual(["managerA"]);
    expect(await waitingFor({ employeeId: ids.director })).toEqual(["Giám đốc"]);
    // Giám đốc trong dữ liệu mẫu không thuộc phòng ban nào.
    expect(await waitingFor({ departmentId: UNASSIGNED_FILTER })).toEqual(["Giám đốc"]);
  });
});

describe("dùng app", () => {
  const ping = (body: unknown, headers: Record<string, string> = {}) =>
    POST(new Request("http://localhost/api/activity", { method: "POST", body: JSON.stringify(body), headers }));
  const rows = async () => (await pool.query("SELECT user_id, section FROM user_activity_days")).rows;

  it("ghi đúng người đang đăng nhập, gửi lặp không tạo thêm dòng", async () => {
    actAs("staffA");
    expect((await ping({ section: "LEAVE" })).status).toBe(204);
    expect((await ping({ section: "LEAVE" })).status).toBe(204);
    expect(await rows()).toEqual([{ user_id: ids.staffA, section: "LEAVE" }]);
  });

  it("từ chối khi chưa đăng nhập, mục lạ, mạo danh người khác hoặc gửi từ trang khác", async () => {
    actAs(null);
    expect((await ping({ section: "LEAVE" })).status).toBe(401);
    actAs("staffA");
    expect((await ping({ section: "KHAC" })).status).toBe(400);
    expect((await ping({ section: "LEAVE", userId: ids.staffB })).status).toBe(400);
    expect((await ping({ section: "LEAVE" }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect(await rows()).toEqual([]);
  });

  it("đếm theo ngày và xoá dữ liệu quá 180 ngày", async () => {
    await pool.query(
      `INSERT INTO user_activity_days (user_id, day, section) VALUES
         ($1, '2026-03-02', 'HOME'), ($1, '2026-03-02', 'LEAVE'), ($1, '2026-03-03', 'LEAVE'),
         ($1, '2026-04-02', 'HOME'), ($2, '2026-03-02', 'LEAVE'), ($2, CURRENT_DATE - 400, 'HOME')`,
      [ids.staffA, ids.staffB],
    );
    const usage = await getActivityUsage(FROM, TO);
    expect(usage.users.get(ids.staffA)).toEqual({ days: 2, lastDay: "2026-04-02", sections: ["LEAVE", "HOME"] });
    expect(usage.sections).toEqual([
      { section: "LEAVE", people: 2, days: 3 },
      { section: "HOME", people: 1, days: 1 },
    ]);
    await purgeOldActivityDays();
    const left = await pool.query("SELECT 1 FROM user_activity_days WHERE day < CURRENT_DATE - 181");
    expect(left.rowCount).toBe(0);
  });
});

it("danh sách chỉ gồm người đang làm việc", async () => {
  await pool.query("UPDATE users SET employment_status = 'TERMINATED', is_active = FALSE WHERE id = $1", [ids.peerA]);
  const employees = (await getBehaviorEmployees()).map(({ id }) => id);
  expect(employees).toContain(ids.staffA);
  expect(employees).not.toContain(ids.peerA);
});

/** Ghi giờ chấm công tháng 3/2026: { ngày: [vào, ra, ca đêm...] }. */
const attendance = (owner: UserKey, days: Record<number, string[]>, section = "IT") =>
  pool.query(
    `INSERT INTO attendance_rows (month, row_order, user_id, employee_name, section, days)
     VALUES ($1, (SELECT COUNT(*) FROM attendance_rows), $2, $3, $4, $5::jsonb)`,
    [FROM, ids[owner], owner, section, JSON.stringify(
      Array.from({ length: 31 }, (_, index) => [0, 1, 2, 3].map((cell) => days[index + 1]?.[cell] ?? "")),
    )],
  );
const attendanceSignals = async (owner: UserKey, settings: BehaviorSettings = SETTINGS) =>
  (await getEmployeeSignals(ids[owner], FROM, TO, settings))
    .filter(({ request_type }) => request_type === "ATTENDANCE")
    .map(({ kind, day, minutes }) => `${day.slice(8)} ${kind} ${minutes}`)
    .sort();

describe("đối chiếu giờ chấm công", () => {
  it("tính khi lệch quá số phút cho phép; bỏ Chủ nhật, ngày lễ, ca đêm, ký hiệu nghỉ, ngày thiếu giờ", async () => {
    await pool.query("INSERT INTO holidays (name, start_date, end_date) VALUES ('Lễ', '2026-03-12', '2026-03-12')");
    const bad = ["08:00", "17:00"];
    await attendance("staffA", {
      2: ["07:35", "17:55"],
      3: ["07:36", "17:54"],
      4: ["7:20", "18:30"],
      5: ["09:00", ""],
      6: ["KCV", "17:00"],
      7: ["09:00", "18:00", "1/2P"],
      8: bad,
      9: ["", "", "19:00", "05:00"],
      10: ["09:00", "00:30"],
      12: bad,
      13: ["09:00", "99:99"],
    });
    expect(await attendanceSignals("staffA")).toEqual(["03 EARLY_NO_REQUEST 6", "03 LATE_NO_REQUEST 6"]);
  });

  it("đã làm đơn thì không tính, đơn đã hủy thì coi như không có", async () => {
    const bad = ["09:00", "16:00"];
    await attendance("staffA", { 2: bad, 3: bad, 4: bad, 5: bad, 6: bad, 9: bad, 10: bad });
    const day = (value: number) => ({ request_date: `2026-03-${String(value).padStart(2, "0")}` });
    const kind = (request_kind: string) => ({ request_kind, reason_type: "NOT_APPLICABLE" });
    await newOutOffice("staffA", { ...day(2), ...kind("LATE_ARRIVAL"), status: "RECORDED" });
    await newOutOffice("staffA", { ...day(3), ...kind("EARLY_DEPARTURE"), status: "REJECTED" });
    await newOutOffice("staffA", { ...day(4), ...kind("EARLY_DEPARTURE"), status: "CANCELLED" });
    // Ra ngoài từ 15:30 tới hết giờ: giải thích được giờ ra, không giải thích giờ vào.
    await newOutOffice("staffA", { ...day(5), start_time: "15:30", end_time: "18:00", status: "APPROVED" });
    // Ra ngoài giữa giờ không liên quan.
    await newOutOffice("staffA", { ...day(6), start_time: "10:00", end_time: "11:00", status: "COMPLETED" });
    await newLeave("staffA", { start_date: "2026-03-09", end_date: "2026-03-09", end_day_part: "MORNING", status: "COMPLETED" });
    await newLeave("staffA", { start_date: "2026-03-09", end_date: "2026-03-10", status: "REJECTED" });
    expect(await attendanceSignals("staffA")).toEqual([
      "02 EARLY_NO_REQUEST 120",
      "03 LATE_NO_REQUEST 90",
      "04 EARLY_NO_REQUEST 120",
      "04 LATE_NO_REQUEST 90",
      "05 LATE_NO_REQUEST 90",
      "06 EARLY_NO_REQUEST 120",
      "06 LATE_NO_REQUEST 90",
      "09 EARLY_NO_REQUEST 120",
      "10 EARLY_NO_REQUEST 120",
      "10 LATE_NO_REQUEST 90",
    ]);
  });

  it("theo cài đặt: giờ làm, bộ phận theo ca, loại dấu hiệu bị tắt, người được miễn", async () => {
    await attendance("staffA", { 3: ["08:10", "17:00"] });
    await attendance("staffB", { 3: ["08:10", "17:00"] }, " LÁI XE");
    expect(await attendanceSignals("staffB")).toEqual([]);
    expect(await attendanceSignals("staffB", { ...SETTINGS, excludedSections: [] })).toHaveLength(2);
    expect(await attendanceSignals("staffA", { ...SETTINGS, startTime: "08:00", endTime: "17:00" })).toEqual([
      "03 LATE_NO_REQUEST 10",
    ]);
    expect(await attendanceSignals("staffA", { ...SETTINGS, disabledSignals: ["LATE_NO_REQUEST"] })).toEqual([
      "03 EARLY_NO_REQUEST 60",
    ]);
    actAs("admin");
    expect(await setAttendanceExemptionAction({}, form({ userId: ids.staffA, exempt: "true" }))).toHaveProperty("success");
    expect(await attendanceSignals("staffA")).toEqual([]);
    await setAttendanceExemptionAction({}, form({ userId: ids.staffA, exempt: "false" }));
    expect(await attendanceSignals("staffA")).toHaveLength(2);
  });

  it("biết kỳ nào có giờ chấm công, và dấu hiệu gần nhất của từng người", async () => {
    await attendance("staffA", { 3: ["09:00", "18:00"] });
    expect(
      await getAttendanceCoverage({ fromDate: "2026-03-10", toDate: "2026-03-20", previousFrom: "2026-02-10", previousTo: "2026-02-20" }),
    ).toEqual({ current: true, previous: false });
    const records = await getEmployeeRecords("2026-01-01", "2026-04-15", SETTINGS);
    const of = (owner: UserKey) => records.find(({ employee_id }) => employee_id === ids[owner]);
    expect(of("staffA")).toMatchObject({ last_signal: "2026-03-03", attendance_months: ["2026-03"] });
    expect(of("staffB")).toMatchObject({ last_signal: null, attendance_months: [] });
  });
});

const settingsForm = (fields: Record<string, string> = {}, lists: Record<string, string[]> = {}) => {
  const data = form({
    watchThreshold: "2", attentionThreshold: "4", startTime: "08:00", endTime: "17:30", graceMinutes: "0", praiseMonths: "3",
    ...fields,
  });
  const all = { signals: [...SCORED_SIGNALS], enabledSignals: [...SCORED_SIGNALS], ...lists };
  for (const [name, values] of Object.entries(all)) for (const value of values) data.append(name, value);
  return data;
};

describe("cài đặt và ghi chú", () => {
  it("lưu rồi trở về mặc định, có ghi nhật ký", async () => {
    actAs("admin");
    const lists = { enabledSignals: ["LATE_ARRIVAL"], sections: ["IT", "Kho"], comparedSections: ["IT"] };
    expect(await saveBehaviorSettingsAction({}, settingsForm({}, lists))).toHaveProperty("success");
    expect(await getBehaviorSettings()).toEqual({
      watchThreshold: 2, attentionThreshold: 4, startTime: "08:00", endTime: "17:30", graceMinutes: 0, praiseMonths: 3,
      disabledSignals: SCORED_SIGNALS.filter((kind) => kind !== "LATE_ARRIVAL"),
      excludedSections: ["Kho"],
      monthlySummary: false,
    });
    expect(await saveBehaviorSettingsAction({}, settingsForm({ graceMinutes: "" }))).toHaveProperty("error");
    await resetBehaviorSettingsAction();
    expect(await getBehaviorSettings()).toEqual(DEFAULT_BEHAVIOR_SETTINGS);
    const audit = await pool.query("SELECT 1 FROM audit_logs WHERE action = 'UPDATE_BEHAVIOR_SETTINGS' AND actor_id = $1", [ids.admin]);
    expect(audit.rowCount).toBe(2);
  });

  it("thêm, đến hẹn, xem lại, xóa ghi chú", async () => {
    actAs("admin");
    const fields = { userId: ids.staffA, talkedOn: DAY, reason: " Đi muộn ", reviewOn: "2026-03-20" };
    expect(await addBehaviorNoteAction({}, form(fields))).toHaveProperty("success");
    expect(await addBehaviorNoteAction({}, form({ ...fields, userId: DUMMY_ID }))).toEqual({ error: "Không tìm thấy nhân viên." });
    const [note] = await getEmployeeNotes(ids.staffA);
    expect(note).toMatchObject({ talked_on: DAY, reason: "Đi muộn", review_on: "2026-03-20", is_reviewed: false, created_by_name: "admin" });
    expect(await getDueReviews("2026-03-19")).toEqual([]);
    expect(await getDueReviews("2026-03-20")).toEqual([{ user_id: ids.staffA, full_name: "staffA", review_on: "2026-03-20" }]);
    await reviewBehaviorNoteAction({}, form({ id: note.id }));
    expect(await getDueReviews("2026-03-20")).toEqual([]);
    expect(await deleteBehaviorNoteAction({}, form({ id: note.id }))).toHaveProperty("success");
    expect(await deleteBehaviorNoteAction({}, form({ id: note.id }))).toHaveProperty("error");
  });

  it("vai trò khác không ghi được gì và không tải được file", async () => {
    const attempts = [
      () => saveBehaviorSettingsAction({}, settingsForm()),
      () => resetBehaviorSettingsAction(),
      () => setAttendanceExemptionAction({}, form({ userId: ids.staffB, exempt: "true" })),
      () => addBehaviorNoteAction({}, form({ userId: ids.staffB, talkedOn: DAY, reason: "x" })),
      () => reviewBehaviorNoteAction({}, form({ id: DUMMY_ID })),
      () => deleteBehaviorNoteAction({}, form({ id: DUMMY_ID })),
    ];
    for (const role of ["staffA", "leadA", "managerA", "director", "accountant", "security"] as const) {
      actAs(role);
      for (const attempt of attempts) expect(await attempt()).toEqual({ error: "Chỉ Admin được làm việc này." });
      expect((await download()).status).toBe(403);
    }
    actAs(null);
    expect((await download()).status).toBe(401);
    const saved = await pool.query(
      `SELECT 1 FROM behavior_settings UNION ALL SELECT 1 FROM behavior_notes UNION ALL SELECT 1 FROM behavior_attendance_exemptions`,
    );
    expect(saved.rowCount).toBe(0);
  });
});

const DUMMY_ID = "11111111-1111-4111-8111-111111111111";
const download = (params = "") => exportExcel(new NextRequest(`http://localhost/api/admin/behavior/export?${params}`));

it("Excel: đúng người theo bộ lọc, bỏ cột của loại đang tắt", async () => {
  await attendance("staffA", { 3: ["09:00", "16:00"], 4: ["09:00", "16:00"], 5: ["09:00", "18:00"] });
  await attendance("staffB", { 3: ["09:00", "18:00"] });
  await pool.query(
    "INSERT INTO behavior_settings (settings) VALUES ($1::jsonb)",
    [JSON.stringify({ ...SETTINGS, disabledSignals: ["REJECTED"] })],
  );
  actAs("admin");
  const rowsOf = async (params: string) => {
    const response = await download(params);
    expect(response.status).toBe(200);
    const book = XLSX.read(await response.arrayBuffer());
    return XLSX.utils.sheet_to_json<Record<string, unknown>>(book.Sheets[book.SheetNames[0]], { range: 3 });
  };
  const watched = await rowsOf("view=month&month=2026-03&level=ATTENTION");
  expect(watched).toHaveLength(1);
  expect(watched[0]).toMatchObject({
    "Họ tên": "staffA", "Phòng ban": "Phòng A", "Mức": "Cần chú ý", "Tổng dấu hiệu": 5,
    "Đi muộn không làm đơn": 3, "Về sớm không làm đơn": 2, "Mức kỳ trước": "Bình thường",
  });
  expect(watched[0]).not.toHaveProperty("Bị từ chối");
  expect((await rowsOf(`view=month&month=2026-03&employeeId=${ids.staffB}`)).map((row) => row["Họ tên"])).toEqual(["staffB"]);
});

describe("tóm tắt hằng tháng", () => {
  it("gửi từ 8 giờ ngày 1, bù tới ngày 7", () => {
    expect(summaryMonthDue(new Date("2027-01-01T07:59:00+07:00"))).toBeNull();
    expect(summaryMonthDue(new Date("2027-01-01T08:00:00+07:00"))).toBe("2026-12");
    expect(summaryMonthDue(new Date("2027-01-07T00:10:00+07:00"))).toBe("2026-12");
    expect(summaryMonthDue(new Date("2027-01-08T08:00:00+07:00"))).toBeNull();
  });

  it("chỉ Admin nhận, một lần mỗi tháng dù chạy cùng lúc; tắt thì không gửi", async () => {
    const late = { request_kind: "LATE_ARRIVAL", reason_type: "NOT_APPLICABLE", status: "RECORDED" };
    for (let day = 10; day < 15; day += 1) {
      await newOutOffice("staffA", { ...late, request_date: `2026-03-${day}` });
      await newOutOffice("staffB", { ...late, request_date: `2026-02-${day}` });
    }
    const saveSettings = (settings: BehaviorSettings) =>
      pool.query(
        `INSERT INTO behavior_settings (settings) VALUES ($1::jsonb)
         ON CONFLICT (id) DO UPDATE SET settings = EXCLUDED.settings`,
        [JSON.stringify(settings)],
      );
    await saveSettings({ ...SETTINGS, monthlySummary: false });
    expect(await sendMonthlySummary("2026-03", "2026-04-01")).toBe(false);
    await saveSettings(SETTINGS);
    const runs = await Promise.all([1, 2, 3].map(() => sendMonthlySummary("2026-03", "2026-04-01")));
    expect(runs.filter(Boolean)).toHaveLength(1);
    expect(await sendMonthlySummary("2026-03", "2026-04-02")).toBe(false);
    const sent = await pool.query("SELECT user_id, title, body, url FROM notifications");
    expect(sent.rows).toEqual([{
      user_id: ids.admin,
      title: "Đánh giá hành vi tháng 3/2026",
      body: "1 người mới lên mức Cần chú ý: staffA. 1 người cải thiện: staffB.",
      url: "/admin/behavior?view=month&month=2026-03",
    }]);
  });
});
