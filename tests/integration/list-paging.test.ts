import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getHrAdminData } from "@/lib/admin/queries";
import { countApprovalMetricDetails, getApprovalMetricDetails } from "@/lib/dashboard/queries";
import { pool } from "@/lib/db/pool";
import type { RowLimit } from "@/lib/db/row-limit";
import { getSafeUserById } from "@/lib/db/queries/users";
import { getEmployeeDirectory } from "@/lib/employees/queries";
import {
  countScopedLeaveRequests, countVisibleLeaveRequests, getScopedLeaveRequests, getVisibleLeaveRequests,
} from "@/lib/leave/queries";
import {
  countScopedOutOfficeRequests, countVisibleOutOfficeRequests, getScopedOutOfficeRequests, getVisibleOutOfficeRequests,
} from "@/lib/out-office/queries";
import { LEAVE_DATE, createWorld, ids, newLeave, newOutOffice, type UserKey } from "./support/world";

/** Tổng số để phân trang phải khớp danh sách; ghép các trang lại phải đủ, không trùng, không sót. */
const VIEWERS: UserKey[] = ["staffA", "leadA", "managerA", "director", "accountant", "admin"];

async function expectPaging(
  total: number,
  read: (limit?: { limit: number; offset: number }) => Promise<Array<{ id: string }>>,
) {
  const all = (await read()).map((row) => row.id);
  expect(total).toBe(all.length);
  const paged: string[] = [];
  for (let offset = 0; offset < total; offset += 3) {
    const rows = await read({ limit: 3, offset });
    expect(rows.length).toBe(Math.min(3, total - offset));
    paged.push(...rows.map((row) => row.id));
  }
  expect(paged).toEqual(all);
}

beforeAll(async () => {
  await createWorld();
  // Cùng ngày, cùng giờ tạo: chỉ có id phân thứ tự, dễ lộ lỗi trùng/sót giữa hai trang.
  const created_at = new Date();
  const back = (time: string) => ({
    status: "COMPLETED", actual_departure_at: new Date(`${LEAVE_DATE}T09:00:00+07:00`),
    actual_return_at: new Date(`${LEAVE_DATE}T${time}:00+07:00`), created_at,
  });
  for (const owner of ["staffA", "staffA2", "staffB", "leadA", "accountant"] as UserKey[]) {
    for (const status of ["PENDING", "COMPLETED", "REJECTED"]) {
      const leave = await newLeave(owner, { status, created_at, duration_days: status === "COMPLETED" ? 3 : 1 });
      const out = await newOutOffice(owner, { status, created_at });
      await pool.query(
        `INSERT INTO approval_history (request_id, request_type, approver_id, action, created_at)
         VALUES ($1, 'LEAVE', $3, 'APPROVED_LEAD', $4), ($2, 'OUT_OFFICE', $3, 'REJECTED', $4)`,
        [leave, out, ids.managerA, created_at],
      );
    }
    await newOutOffice(owner, back("10:40"));
    await newOutOffice(owner, back("19:30"));
    await newOutOffice(owner, { request_kind: "LATE_ARRIVAL", status: "RECORDED", created_at });
  }
});
afterAll(() => pool.end());

describe.each(VIEWERS)("phân trang danh sách, người xem %s", (key) => {
  const viewer = async () => (await getSafeUserById(ids[key]))!;

  it("đơn nghỉ phép", async () => {
    const user = await viewer();
    for (const status of ["ALL", "PENDING"]) {
      await expectPaging(await countVisibleLeaveRequests(user, status), (page) => getVisibleLeaveRequests(user, status, page));
    }
    for (const filter of [
      {}, { status: "PENDING_GROUP" }, { status: "APPROVED_GROUP" }, { durationOverTwoDays: true },
      { employeeId: ids.staffA }, { departmentId: "none" }, { fromDate: LEAVE_DATE, toDate: LEAVE_DATE },
      { fromDate: "2000-01-01", toDate: "2000-01-02" },
    ]) {
      await expectPaging(await countScopedLeaveRequests(user, filter), (page) => getScopedLeaveRequests(user, filter, page));
    }
  });

  it("đơn ra ngoài", async () => {
    const user = await viewer();
    for (const status of ["ALL", "COMPLETED"]) {
      await expectPaging(await countVisibleOutOfficeRequests(user, status), (page) => getVisibleOutOfficeRequests(user, status, page));
    }
    for (const filter of [
      {}, { status: "TRACKED" }, { lateReturn: true }, { lateReturn: true, sort: "delay" as const }, { lateEarlyOnly: true },
      { actualTracking: true, overtimeOnly: true }, { employeeId: ids.staffA }, { departmentId: "none" },
      { fromDate: LEAVE_DATE, toDate: LEAVE_DATE },
    ]) {
      await expectPaging(await countScopedOutOfficeRequests(user, filter), (page) => getScopedOutOfficeRequests(user, filter, page));
    }
  });

  it("lịch sử duyệt", async () => {
    const user = await viewer();
    for (const [from, to] of [[undefined, undefined], [LEAVE_DATE, LEAVE_DATE], ["2000-01-01", "2000-01-02"]]) {
      await expectPaging(await countApprovalMetricDetails(user, from, to), (page?: RowLimit & { limit: number; offset: number }) =>
        getApprovalMetricDetails(user, from, to, page ?? { limit: 100, offset: 0 }));
    }
  });
});

it("dữ liệu mẫu đủ để các bộ lọc trên không rỗng", async () => {
  const admin = (await getSafeUserById(ids.admin))!;
  expect(await countScopedLeaveRequests(admin)).toBe(15);
  expect(await countScopedOutOfficeRequests(admin, { lateReturn: true })).toBe(5);
  expect(await countScopedOutOfficeRequests(admin, { overtimeOnly: true })).toBe(5);
  expect(await countApprovalMetricDetails(admin)).toBe(30);
});

it("nhân viên trùng tên: ghép các trang không lặp, không sót; trang vượt quá về trang cuối", async () => {
  await pool.query(
    `INSERT INTO users (email, login_username, full_name, role, roles, is_active, employment_status)
     SELECT 'trung' || n || '@integration.test', 'trung' || n, 'Nguyễn Trùng Tên', 'STAFF', '{STAFF}', TRUE, 'ACTIVE'
       FROM generate_series(1, 25) n`,
  );
  const admin = (await getSafeUserById(ids.admin))!;
  const readers = [
    async (page: number) => {
      const result = await getEmployeeDirectory(admin, { page: { page, pageSize: 10 } });
      return { ...result, ids: result.employees.map((row) => row.id) };
    },
    async (page: number) => {
      const result = await getHrAdminData({ page: { page, pageSize: 10 } });
      return { ...result, ids: result.users.map((row) => row.id) };
    },
  ];
  for (const read of readers) {
    const first = await read(1);
    const pages = Math.ceil(first.total / 10);
    const seen = new Set<string>();
    for (let page = 1; page <= pages; page++) (await read(page)).ids.forEach((id) => seen.add(id));
    expect(seen.size).toBe(first.total);
    const beyond = await read(99);
    expect(beyond).toMatchObject({ page: pages, hasNext: false });
    expect(beyond.ids.length).toBeGreaterThan(0);
  }
});
