import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  canViewAdvancedReport, countApprovalMetricDetails, emptyHrAdvancedReport, getAbsenceTrend, getApprovalMetricDetails,
  getDashboardStats, getHrAdvancedReport, getLeaveRanking, getRecentActivities, getScopeReport,
  type AbsenceTrendGrouping, type DashboardStatusFilters,
} from "@/lib/dashboard/queries";
import { pool } from "@/lib/db/pool";
import { getSafeUserById } from "@/lib/db/queries/users";
import { countScopedLeaveRequests } from "@/lib/leave/queries";
import { USER_KEYS, createWorld, ids, newLeave, newOutOffice, type UserKey } from "./support/world";

const viewer = async (key: UserKey) => (await getSafeUserById(ids[key]))!;
const at = (time: string, day: string) => `${day} ${time}+07`;

type Extra = Record<string, unknown>;
const leave = (owner: UserKey, from: string, to = from, extra: Extra = {}) =>
  newLeave(owner, { start_date: from, end_date: to, ...extra });
const outing = (owner: UserKey, day: string, extra: Extra = {}) => newOutOffice(owner, { request_date: day, ...extra });
/** Đơn ra ngoài 09:00–10:00 đã hoàn tất, về lúc `returnedAt`. */
const returned = (owner: UserKey, day: string, returnedAt: string, extra: Extra = {}) =>
  outing(owner, day, {
    status: "COMPLETED", actual_departure_at: at("09:00", day), actual_return_at: at(returnedAt, day), ...extra,
  });
const decide = (type: "LEAVE" | "OUT_OFFICE", id: string, action: string, time: string | Date = new Date()) =>
  pool.query(
    "INSERT INTO approval_history (request_type, request_id, approver_id, action, created_at) VALUES ($1, $2, $3, $4, $5)",
    [type, id, ids.admin, action, time],
  );

beforeAll(createWorld);
afterAll(() => pool.end());

/** Ai thấy đơn của ai: ghi tay theo quy định phân quyền, không tính lại bằng chính code cần kiểm tra. */
const DEPARTMENT_A: UserKey[] = ["managerA", "managerALeadB", "leadA", "staffA", "peerA", "staffA2"];
const TEAM_B1: UserKey[] = ["leadB", "staffB", "crossStaff"];
const VISIBLE: Record<UserKey, UserKey[]> = {
  admin: USER_KEYS,
  director: USER_KEYS,
  director2: USER_KEYS,
  accountant: USER_KEYS,
  accountantLeadB: USER_KEYS,
  // Là quản lý trực tiếp của crossStaff ở phòng B, nhưng báo cáo không mở rộng theo quản lý trực tiếp.
  managerA: DEPARTMENT_A,
  managerB: ["managerB", "accountantLeadB", ...TEAM_B1],
  managerALeadB: [...DEPARTMENT_A, ...TEAM_B1],
  leadA: ["leadA", "staffA", "peerA"],
  leadB: TEAM_B1,
  security: ["security"],
  staffA: ["staffA"],
  peerA: ["peerA"],
  staffA2: ["staffA2"],
  staffB: ["staffB"],
  crossStaff: ["crossStaff"],
};
const NO_ADVANCED_REPORT: UserKey[] = ["security", "staffA", "peerA", "staffA2", "staffB", "crossStaff"];

describe("giới hạn dữ liệu theo vai trò", () => {
  /** Mỗi người có đơn ở một ngày riêng: lọc đúng ngày đó là biết người xem có thấy người ấy không. */
  const dayOf = (owner: UserKey) => `2026-03-${String(USER_KEYS.indexOf(owner) + 1).padStart(2, "0")}`;

  /** Những người `read` thấy được; mọi con số của cùng một ngày phải cùng là 1 hoặc cùng là 0. */
  async function seenBy(read: (day: string) => Promise<number[]>) {
    const seen: UserKey[] = [];
    for (const owner of USER_KEYS) {
      const numbers = await read(dayOf(owner));
      expect(new Set(numbers).size, `${owner}: ${numbers}`).toBe(1);
      if (numbers[0] === 1) seen.push(owner);
    }
    return seen;
  }

  beforeAll(async () => {
    for (const owner of USER_KEYS) {
      const day = dayOf(owner);
      await decide("LEAVE", await leave(owner, day, day, { status: "COMPLETED", duration_days: 3 }), "APPROVED_LEAD");
      await decide("OUT_OFFICE", await returned(owner, day, "10:30"), "APPROVED_LEAD");
    }
  });

  describe.each(USER_KEYS)("%s", (key) => {
    const visible = USER_KEYS.filter((owner) => VISIBLE[key].includes(owner));
    const advanced = NO_ADVANCED_REPORT.includes(key) ? [] : visible;

    it("bảng phạm vi", async () => {
      const user = await viewer(key);
      expect(await seenBy(async (day) => {
        const { totals, departments } = await getScopeReport(user, day, day);
        return [totals.leaveTotal, totals.leaveEmployees, totals.outOfficeTotal, totals.outOfficeEmployees, departments.length];
      })).toEqual(visible);
      const { totals } = await getScopeReport(user);
      expect([totals.leaveTotal, totals.outOfficeTotal]).toEqual([visible.length, visible.length]);
    });

    it("xu hướng vắng mặt: cả đầu, cuối kỳ cũng chỉ lấy từ đơn trong phạm vi", async () => {
      const trend = await getAbsenceTrend(await viewer(key), undefined, undefined, "day");
      const days = visible.map(dayOf);
      expect([trend[0].fromDate, trend.at(-1)!.toDate]).toEqual([days[0], days.at(-1)]);
      expect(trend.filter((item) => item.leaveEmployees === 1).map((item) => item.fromDate)).toEqual(days);
      expect(trend.filter((item) => item.outOfficeEmployees === 1).map((item) => item.fromDate)).toEqual(days);
    });

    it("xếp hạng nghỉ và báo cáo chuyên sâu", async () => {
      const user = await viewer(key);
      expect(canViewAdvancedReport(user)).toBe(advanced.length > 0);
      const ranking = await getLeaveRanking(user, { limit: 100 });
      expect(ranking.total).toBe(advanced.length);
      expect(ranking.items.map((item) => item.employeeName).sort()).toEqual([...advanced].sort());
      expect(await seenBy(async (day) => {
        const report = await getHrAdvancedReport(user, day, day);
        return [
          report.topLeaveEmployees.length, report.topLeaveEmployeeTotal, report.longLeaveRequests.length, report.longLeaveCount,
          report.lateOutOfficeDetails.length, report.lateOutOfficeReturns, report.actualTracking.completedCount,
        ];
      })).toEqual(advanced);
    });

    it("lịch sử duyệt", async () => {
      const user = await viewer(key);
      const rows = await getApprovalMetricDetails(user, undefined, undefined, { limit: 100, offset: 0 });
      for (const type of ["LEAVE", "OUT_OFFICE"]) {
        const names = rows.filter((row) => row.request_type === type).map((row) => row.employee_name);
        expect(names.sort()).toEqual([...visible].sort());
      }
      expect(await countApprovalMetricDetails(user)).toBe(visible.length * 2);
    });

    it("số liệu và hoạt động cá nhân: chỉ đơn của chính mình", async () => {
      const user = await viewer(key);
      expect(await getDashboardStats(user)).toMatchObject({ myLeaveTotal: 1, myOutOfficeTotal: 1 });
      const own = await pool.query<{ id: string }>(
        `SELECT id FROM leave_requests WHERE employee_id = $1
         UNION ALL SELECT id FROM out_office_requests WHERE employee_id = $1`,
        [ids[key]],
      );
      expect((await getRecentActivities(user)).map(({ id }) => id).sort()).toEqual(own.rows.map(({ id }) => id).sort());
    });
  });
});

describe("cách đếm", () => {
  const DAY = "2026-03-10";
  const created = (minute: number) => ({ created_at: new Date(Date.UTC(2026, 2, 1, 2, minute)) });

  beforeEach(async () => {
    await pool.query("DELETE FROM leave_requests; DELETE FROM out_office_requests; DELETE FROM approval_history");
  });

  it("số liệu cá nhân: gộp theo trạng thái, đơn nghỉ vắt qua đầu kỳ vẫn tính", async () => {
    for (const status of ["PENDING", "APPROVED_BY_LEAD", "WAITING_FOR_DOC", "COMPLETED", "REJECTED", "CANCELLED"]) {
      await leave("staffA", DAY, DAY, { status });
    }
    for (const status of ["PENDING", "APPROVED", "RECORDED", "COMPLETED", "REJECTED", "CANCELLED"]) {
      await outing("staffA", DAY, { status });
    }
    await leave("staffA", "2026-02-27", "2026-03-02", { status: "COMPLETED" });
    await outing("staffA", "2026-02-27", { status: "COMPLETED" });

    const user = await viewer("staffA");
    const march = {
      myLeaveTotal: 7, myLeavePending: 2, myLeaveApproved: 3, myLeaveRejected: 1,
      myOutOfficeTotal: 6, myOutOfficePending: 1, myOutOfficeActive: 1, myOutOfficeRecorded: 1, myOutOfficeCompleted: 1,
    };
    expect(await getDashboardStats(user, "2026-03-01", "2026-03-31")).toEqual(march);
    expect(await getDashboardStats(user)).toEqual({ ...march, myOutOfficeTotal: 7, myOutOfficeCompleted: 2 });
    expect(await getDashboardStats(user, "2026-03-03")).toMatchObject({ myLeaveTotal: 6, myOutOfficeTotal: 6 });
    expect(await getDashboardStats(user, undefined, "2026-03-09")).toMatchObject({ myLeaveTotal: 1, myOutOfficeTotal: 1 });
    expect(new Set(Object.values(await getDashboardStats(await viewer("staffB"))))).toEqual(new Set([0]));
  });

  it("hoạt động gần đây: tối đa 5 đơn của cả hai loại, mới nhất trước", async () => {
    const notApplicable = { reason_type: "NOT_APPLICABLE", reason: null };
    await leave("staffA", DAY, DAY, created(0));
    const late = await outing("staffA", DAY, { ...created(1), ...notApplicable, request_kind: "LATE_ARRIVAL", status: "RECORDED" });
    const trip = await leave("staffA", "2026-03-12", "2026-03-13", { ...created(2), duration_days: 1.5, reason: "Về quê" });
    const early = await outing("staffA", DAY, { ...created(3), ...notApplicable, request_kind: "EARLY_DEPARTURE" });
    const work = await outing("staffA", DAY, { ...created(4), status: "APPROVED", reason: "Gặp khách" });
    const personal = await outing("staffA", DAY, { ...created(5), reason_type: "PERSONAL", estimated_hours: 1.25 });

    const items = await getRecentActivities(await viewer("staffA"));
    const time = "10/03/2026 (09:00 - 10:00)";
    expect(items.map(({ createdAt, ...item }) => ({ ...item, minute: createdAt.getUTCMinutes() }))).toEqual([
      { id: personal, type: "OUT_OFFICE", title: "Ra ngoài (Việc riêng): 1.25h", subtitle: "Lý do ban đầu", dateInfo: time, status: "PENDING", link: `/out-office/${personal}`, minute: 5 },
      { id: work, type: "OUT_OFFICE", title: "Ra ngoài (Việc công): 1h", subtitle: "Gặp khách", dateInfo: time, status: "APPROVED", link: `/out-office/${work}`, minute: 4 },
      { id: early, type: "OUT_OFFICE", title: "Về sớm", subtitle: "Ra ngoài", dateInfo: time, status: "PENDING", link: `/out-office/${early}`, minute: 3 },
      { id: trip, type: "LEAVE", title: "Nghỉ phép: 1.5 ngày làm việc", subtitle: "Về quê", dateInfo: "12/03/2026 → 13/03/2026", status: "PENDING", link: `/leave/${trip}`, minute: 2 },
      { id: late, type: "OUT_OFFICE", title: "Đi muộn", subtitle: "Ra ngoài", dateInfo: time, status: "RECORDED", link: `/out-office/${late}`, minute: 1 },
    ]);
  });

  it.each([
    ["nghỉ phép", newLeave, newOutOffice],
    ["ra ngoài", newOutOffice, newLeave],
  ])("hoạt động gần đây: 5 đơn mới nhất đều là %s thì hiện đủ cả 5", async (_kind, addNewest, addOlder) => {
    await addOlder("staffA", created(0));
    const newest: string[] = [];
    for (let minute = 1; minute <= 5; minute++) newest.unshift(await addNewest("staffA", created(minute)));
    expect((await getRecentActivities(await viewer("staffA"))).map(({ id }) => id)).toEqual(newest);
  });

  it("hoạt động gần đây: số ngày tròn không kèm số 0 thừa", async () => {
    await leave("staffA", DAY);
    expect((await getRecentActivities(await viewer("staffA")))[0].title).toBe("Nghỉ phép: 1 ngày làm việc");
  });

  it("bảng phạm vi: chia theo phòng ban, dòng tổng bằng cộng các phòng", async () => {
    await leave("admin", DAY); // không có quản lý trực tiếp
    await leave("staffA", DAY);
    await leave("managerA", DAY, DAY, { duration_days: 2 }); // quản lý trực tiếp là Giám đốc
    await leave("staffA", DAY, DAY, { status: "APPROVED_BY_LEAD", duration_days: 2 });
    await leave("staffA", DAY, DAY, { status: "WAITING_FOR_DOC", duration_days: 1.5 });
    await leave("staffA", DAY, DAY, { status: "COMPLETED", duration_days: 2 });
    await leave("peerA", DAY, DAY, { status: "REJECTED" });
    await leave("peerA", DAY, DAY, { status: "CANCELLED" });
    // Phòng B chỉ có đơn ra ngoài.
    await outing("staffB", DAY, { status: "COMPLETED", estimated_hours: 2 });
    await outing("staffB", DAY, { reason_type: "PERSONAL" });
    await outing("crossStaff", DAY, { status: "APPROVED", estimated_hours: 1.5 });
    await outing("crossStaff", DAY, { status: "REJECTED" });
    await outing("crossStaff", DAY, { status: "CANCELLED" });
    await outing("leadB", DAY, { request_kind: "LATE_ARRIVAL", status: "RECORDED", estimated_hours: 0.5 });
    await outing("leadB", DAY, { request_kind: "EARLY_DEPARTURE" });

    const user = await viewer("director");
    const { departments, totals } = await getScopeReport(user);
    expect(departments.map((item) => item.departmentName)).toEqual(["Chưa phân bổ", "Phòng A", "Phòng B"]);
    expect(departments[0]).toMatchObject({
      departmentId: null, leaveTotal: 1, leavePendingManager: 1, leavePendingDirector: 0, outOfficeTotal: 0,
    });
    expect(departments[1]).toMatchObject({
      leaveTotal: 7, leaveFilteredRequests: 7, leaveFilteredEmployees: 3, leaveFilteredDays: 10.5,
      leavePending: 3, leavePendingManager: 1, leavePendingDirector: 2, leavePendingEmployees: 2, leavePendingDays: 5,
      leaveApproved: 2, leaveEmployees: 1, leaveDays: 3.5, leaveCompleted: 1, leaveRejected: 1, leaveCancelled: 1,
      outOfficeTotal: 0,
    });
    expect(departments[2]).toMatchObject({
      leaveTotal: 0, outOfficeTotal: 7, outOfficeFilteredEmployees: 3, outOfficeEmployees: 2, outOfficeHours: 3.5,
      outOfficePending: 2, outOfficeApproved: 1, outOfficeCompleted: 1, outOfficeRejected: 1, outOfficeCancelled: 1,
      outOfficeOutingRequests: 5, outOfficeWorkRequests: 4, outOfficePersonalRequests: 1,
      outOfficeOutingPending: 1, outOfficeOutingApproved: 1, outOfficeOutingCompleted: 1, outOfficeOutingRejected: 1,
      outOfficeLateArrivals: 1, outOfficeEarlyDepartures: 1, outOfficeLateEarlyHours: 0.5,
      lateEarlyApprovedRequests: 1, lateEarlyPendingRequests: 1,
    });
    for (const key of Object.keys(totals) as Array<keyof typeof totals>) {
      expect(totals[key], key).toBe(departments.reduce((sum, item) => sum + (item[key] ?? 0), 0));
    }

    const totalsWith = async (leaveStatus: DashboardStatusFilters["leaveStatus"], outOfficeStatus: DashboardStatusFilters["outOfficeStatus"]) => {
      const { totals } = await getScopeReport(user, undefined, undefined, { leaveStatus, outOfficeStatus });
      return [totals.leaveTotal, totals.outOfficeTotal];
    };
    // Lọc trạng thái nghỉ phép không ảnh hưởng số ra ngoài, và ngược lại.
    expect(await totalsWith("PENDING", "ALL")).toEqual([3, 7]);
    expect(await totalsWith("ALL", "RECORDED")).toEqual([8, 1]);
  });

  it("bảng phạm vi: đơn nghỉ giao với kỳ thì tính, đơn ra ngoài tính theo ngày đơn", async () => {
    await leave("staffA", "2026-02-27", "2026-03-02");
    await leave("staffA", "2026-03-30", "2026-04-02");
    await leave("staffA", "2026-04-03");
    await outing("staffA", "2026-02-28");
    await outing("staffA", "2026-03-31");
    const { totals } = await getScopeReport(await viewer("managerA"), "2026-03-01", "2026-03-31");
    expect([totals.leaveTotal, totals.outOfficeTotal]).toEqual([2, 1]);
  });

  it("xu hướng vắng mặt: gộp theo ngày, tuần, tháng, năm; kỳ đầu và cuối cắt theo khoảng đang xem", async () => {
    const user = await viewer("director");
    const trend = async (from?: string, to?: string, grouping: AbsenceTrendGrouping = "day", filters?: DashboardStatusFilters) =>
      (await getAbsenceTrend(user, from, to, grouping, filters)).map((item) => Object.values(item).join(" "));
    expect(await trend(undefined, undefined, "year")).toEqual([]);

    await leave("staffA", "2026-03-30", "2026-04-02", { status: "COMPLETED" });
    await leave("staffA", "2026-04-06", "2026-04-06", { status: "WAITING_FOR_DOC" });
    await leave("staffB", "2026-04-01", "2026-04-01", { status: "COMPLETED" });
    await leave("staffB", "2026-04-07"); // chờ duyệt: chỉ tính khi lọc đúng trạng thái
    await outing("staffA", "2026-04-01", { status: "APPROVED" });
    await outing("staffA", "2026-04-01", { status: "COMPLETED" });
    await outing("staffA", "2026-04-08");

    // Nhãn kỳ, từ ngày, đến ngày, người nghỉ, đơn nghỉ, người ra ngoài, đơn ra ngoài.
    expect(await trend("2026-03-31", "2026-04-02", "day")).toEqual([
      "31/03 2026-03-31 2026-03-31 1 1 0 0",
      "01/04 2026-04-01 2026-04-01 2 2 1 2",
      "02/04 2026-04-02 2026-04-02 1 1 0 0",
    ]);
    expect(await trend("2026-03-31", "2026-04-08", "week")).toEqual([
      "31/03-05/04 2026-03-31 2026-04-05 2 2 1 2",
      "06-08/04 2026-04-06 2026-04-08 1 1 0 0",
    ]);
    expect(await trend("2026-03-15", "2026-04-20", "month")).toEqual([
      "03/2026 2026-03-15 2026-03-31 1 1 0 0",
      "04/2026 2026-04-01 2026-04-20 2 3 1 2",
    ]);
    // Không chọn kỳ: lấy từ đơn sớm nhất tới muộn nhất, kể cả đơn chờ duyệt.
    expect(await trend(undefined, undefined, "year")).toEqual(["2026 2026-03-30 2026-04-08 2 3 1 2"]);
    expect(await trend("2026-04-01", "2026-04-30", "month", { leaveStatus: "PENDING", outOfficeStatus: "PENDING" })).toEqual([
      "04/2026 2026-04-01 2026-04-30 1 1 1 1",
    ]);
    // Dài hơn một năm thì nhãn ngày kèm năm để không trùng.
    expect((await trend("2025-03-01", "2026-04-01", "day"))[0]).toBe("01/03/25 2025-03-01 2025-03-01 0 0 0 0");
  });

  it("xếp hạng nghỉ: nhiều ngày nhất trước, bằng nhau thì theo tên; tổng gồm cả người chưa hiện", async () => {
    await leave("staffB", DAY, DAY, { status: "COMPLETED", duration_days: 2 });
    await leave("peerA", DAY, DAY, { status: "COMPLETED", duration_days: 2 });
    await leave("staffA", DAY, DAY, { status: "COMPLETED", duration_days: 2 });
    await leave("staffA", DAY, DAY, { status: "WAITING_FOR_DOC", duration_days: 1.5 });
    await leave("leadA", DAY, DAY, { duration_days: 9 }); // chờ duyệt

    const user = await viewer("accountant");
    expect(await getLeaveRanking(user, { limit: 10 })).toEqual({
      total: 3,
      items: [
        { employeeId: ids.staffA, employeeName: "staffA", departmentName: "Phòng A", leaveDays: 3.5, leaveRequests: 2 },
        { employeeId: ids.peerA, employeeName: "peerA", departmentName: "Phòng A", leaveDays: 2, leaveRequests: 1 },
        { employeeId: ids.staffB, employeeName: "staffB", departmentName: "Phòng B", leaveDays: 2, leaveRequests: 1 },
      ],
    });
    const names = async (options: Parameters<typeof getLeaveRanking>[1]) => {
      const { items, total } = await getLeaveRanking(user, options);
      return [total, ...items.map((item) => item.employeeName)];
    };
    expect(await names({ limit: 1, offset: 1 })).toEqual([3, "peerA"]);
    expect(await names({ limit: 0, offset: -5 })).toEqual([3, "staffA"]);
    expect(await names({ limit: 10, statusFilters: { leaveStatus: "PENDING", outOfficeStatus: "ALL" } })).toEqual([1, "leadA"]);
    expect(await names({ limit: 10, fromDate: "2026-04-01" })).toEqual([0]);
    expect(await names({ limit: 10, toDate: "2026-02-28" })).toEqual([0]);
  });

  it("xếp hạng nghỉ: đơn giao với kỳ thì tính đủ số ngày, khớp bảng phạm vi và danh sách mở ra", async () => {
    const approved = (days: number) => ({ status: "COMPLETED", duration_days: days });
    await leave("staffA", "2026-02-20", "2026-02-28", approved(7));
    await leave("staffA", "2026-02-23", "2026-03-01", approved(6));
    await leave("staffA", DAY, DAY, approved(1));
    await leave("staffA", "2026-03-31", "2026-04-02", approved(3));
    await leave("staffA", "2026-04-01", "2026-04-03", approved(3));

    const user = await viewer("managerA");
    const march = { fromDate: "2026-03-01", toDate: "2026-03-31" };
    const { items } = await getLeaveRanking(user, { ...march, limit: 10 });
    expect(items).toMatchObject([{ employeeId: ids.staffA, leaveDays: 10, leaveRequests: 3 }]);
    const { totals } = await getScopeReport(user, march.fromDate, march.toDate);
    expect(totals).toMatchObject({ leaveEmployees: 1, leaveDays: 10, leaveApproved: 3 });
    expect(await countScopedLeaveRequests(user, { ...march, status: "APPROVED_GROUP", employeeId: ids.staffA })).toBe(3);
  });

  it("báo cáo chuyên sâu: về muộn, tăng ca và ảnh cần xem lại giờ", async () => {
    await returned("staffA", "2026-03-10", "10:00");
    const late = await returned("staffB", "2026-03-11", "10:40", { reason: "Gặp khách" });
    const later = await returned("staffA", "2026-03-12", "11:05", { actual_departure_at: null });
    await returned("staffA", "2026-03-13", "19:30"); // sau 18:00: tăng ca (tối đa 60 phút), không tính muộn
    await returned("staffA", "2026-03-14", "10:00", { return_method: "PHOTO" }); // ảnh không có giờ chụp
    await outing("staffA", "2026-03-15", { status: "APPROVED" }); // chưa về

    const user = await viewer("director");
    const report = await getHrAdvancedReport(user);
    expect(report.actualTracking).toEqual({
      completedCount: 5, onTimeCount: 3, lateCount: 2, overtimeCount: 1, overtimeMinutes: 60, returnWarningCount: 1,
    });
    expect(report.lateOutOfficeReturns).toBe(2);
    const schedule = { scheduledStartTime: "09:00", scheduledEndTime: "10:00" };
    expect(report.lateOutOfficeDetails).toEqual([
      {
        id: later, employeeName: "staffA", departmentName: "Phòng A", requestDate: "2026-03-12", ...schedule,
        actualDepartureAt: null, actualReturnAt: "2026-03-12 11:05", reason: "Lý do ban đầu", delayMinutes: 65,
      },
      {
        id: late, employeeName: "staffB", departmentName: "Phòng B", requestDate: "2026-03-11", ...schedule,
        actualDepartureAt: "2026-03-11 09:00", actualReturnAt: "2026-03-11 10:40", reason: "Gặp khách", delayMinutes: 40,
      },
    ]);
    expect((await getHrAdvancedReport(user, "2026-03-12", "2026-03-13")).actualTracking).toMatchObject({
      completedCount: 2, lateCount: 1, overtimeCount: 1,
    });
  });

  it("báo cáo chuyên sâu: danh sách chỉ hiện 10 dòng, tổng vẫn đủ; nghỉ đúng 2 ngày chưa phải nghỉ dài", async () => {
    const owners = USER_KEYS.slice(0, 12);
    for (const [index, owner] of owners.entries()) {
      await leave(owner, DAY, DAY, { status: "COMPLETED", duration_days: 3 + index });
      await returned(owner, DAY, "10:30");
    }
    await leave("crossStaff", DAY, DAY, { status: "COMPLETED", duration_days: 2 });
    const rejected = await leave("crossStaff", DAY, "2026-03-12", { status: "REJECTED", duration_days: 2.5 });

    const user = await viewer("admin");
    const report = await getHrAdvancedReport(user);
    expect([report.longLeaveCount, report.topLeaveEmployeeTotal, report.lateOutOfficeReturns]).toEqual([12, 13, 12]);
    expect(report.longLeaveRequests.map((item) => item.durationDays)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
    expect(report.topLeaveEmployees.map((item) => item.leaveDays)).toEqual([14, 13, 12, 11, 10, 9, 8, 7, 6, 5]);
    expect(report.lateOutOfficeDetails).toHaveLength(10);

    const filtered = await getHrAdvancedReport(user, undefined, undefined, { leaveStatus: "REJECTED", outOfficeStatus: "PENDING" });
    expect(filtered).toEqual({
      ...emptyHrAdvancedReport,
      topLeaveEmployees: [
        { employeeId: ids.crossStaff, employeeName: "crossStaff", departmentName: "Phòng B", leaveDays: 2.5, leaveRequests: 1 },
      ],
      topLeaveEmployeeTotal: 1,
      longLeaveCount: 1,
      longLeaveRequests: [
        { id: rejected, employeeName: "crossStaff", departmentName: "Phòng B", startDate: DAY, endDate: "2026-03-12", durationDays: 2.5 },
      ],
    });
  });

  it("lịch sử duyệt: chỉ lượt duyệt và từ chối, lọc theo ngày của đơn", async () => {
    const created_at = "2026-03-01 08:00+07";
    const leaveId = await leave("staffA", DAY, "2026-03-12", { created_at });
    const outingId = await outing("staffB", "2026-03-20", { created_at });
    await decide("LEAVE", leaveId, "APPROVED_LEAD", "2026-03-02 20:00+07");
    await decide("OUT_OFFICE", outingId, "REJECTED", "2026-03-01 09:30+07");
    for (const action of ["DEPARTURE_CONFIRMED", "RETURN_CONFIRMED", "RETURN_PHOTO"]) await decide("OUT_OFFICE", outingId, action);

    const user = await viewer("director");
    const read = async (from?: string, to?: string) => {
      const rows = await getApprovalMetricDetails(user, from, to);
      expect(await countApprovalMetricDetails(user, from, to)).toBe(rows.length);
      return rows.map((row) => [row.request_id, row.request_type, row.request_date, row.action, row.department_name, Number(row.elapsed_hours)]);
    };
    const approved = [leaveId, "LEAVE", DAY, "APPROVED_LEAD", "Phòng A", 36];
    const rejected = [outingId, "OUT_OFFICE", "2026-03-20", "REJECTED", "Phòng B", 1.5];
    expect(await read()).toEqual([approved, rejected]);
    expect(await read("2026-03-15")).toEqual([rejected]);
    expect(await read(undefined, "2026-03-15")).toEqual([approved]);
  });
});
