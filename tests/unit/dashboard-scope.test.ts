import { beforeEach, describe, expect, it, vi } from "vitest";

const { dbQuery } = vi.hoisted(() => ({ dbQuery: vi.fn() }));
vi.mock("@/lib/db/pool", () => ({ query: dbQuery }));

import { buildReportDataScope } from "@/lib/auth/data-scope";
import {
  canViewAdvancedReport, countApprovalMetricDetails, emptyHrAdvancedReport, getAbsenceTrend, getApprovalMetricDetails,
  getDashboardStats, getHrAdvancedReport, getLeaveRanking, getRecentActivities, getScopeReport,
  type DashboardStatusFilters,
} from "@/lib/dashboard/queries";
import type { UserRole } from "@/lib/types/user";
import { makeUser } from "./helpers";

/**
 * Báo cáo Tổng quan chỉ được đọc đơn trong phạm vi của người xem. Nội dung phạm vi từng vai trò đã
 * kiểm tra ở data-scope.test.ts; ở đây kiểm tra không câu truy vấn nào quên gắn phạm vi đó.
 */
const viewer = (roles: UserRole[]) =>
  makeUser("viewer", roles, { department_id: "d1", team_id: "t1", led_team_ids: ["t1", "t9"] });

const ROLES: Array<[UserRole[], boolean]> = [
  [["STAFF"], false],
  [["SECURITY"], false],
  [["STAFF", "SECURITY"], false],
  [["TEAM_LEAD"], true],
  [["MANAGER"], true],
  [["DIRECTOR"], true],
  [["ACCOUNTANT"], true],
  [["ADMIN"], true],
  [["STAFF", "TEAM_LEAD"], true],
  [["TEAM_LEAD", "MANAGER"], true],
];

const PERIODS: Array<[string | undefined, string | undefined]> = [
  [undefined, undefined],
  ["2026-03-01", undefined],
  [undefined, "2026-03-31"],
  ["2026-03-01", "2026-03-31"],
];
const FILTERS: DashboardStatusFilters[] = [
  { leaveStatus: "ALL", outOfficeStatus: "ALL" },
  { leaveStatus: "PENDING", outOfficeStatus: "REJECTED" },
];

const sent = () => dbQuery.mock.calls as Array<[string, unknown[]]>;

/** Mỗi lần đọc bảng đơn phải có đúng một điều kiện phạm vi, và tham số phạm vi đứng đầu. */
function expectScoped(user: ReturnType<typeof viewer>) {
  const scope = buildReportDataScope(user);
  for (const [sql, params] of sent()) {
    const reads = sql.match(/\b(?:FROM|JOIN) (?:leave_requests|out_office_requests)\b/g) ?? [];
    const scoped = sql.replace(/\s+/g, " ").split(`WHERE ${scope.whereSql}`).length - 1;
    expect(reads.length).toBeGreaterThan(0);
    expect(scoped).toBe(reads.length);
    expect(params.slice(0, scope.params.length)).toEqual(scope.params);
  }
}

beforeEach(() => {
  dbQuery.mockReset().mockResolvedValue({ rows: [{ total: 0 }] });
});

describe.each(ROLES)("người xem %j", (roles, canView) => {
  const user = viewer(roles);

  it(`${canView ? "được" : "không được"} xem báo cáo chuyên sâu`, () => {
    expect(canViewAdvancedReport(user)).toBe(canView);
  });

  it("bảng phạm vi, xu hướng, lịch sử duyệt: mọi truy vấn đều gắn phạm vi", async () => {
    for (const [from, to] of PERIODS) {
      await countApprovalMetricDetails(user, from, to);
      await getApprovalMetricDetails(user, from, to);
      for (const filters of FILTERS) {
        await getScopeReport(user, from, to, filters);
        for (const grouping of ["day", "week", "month", "year"] as const) {
          await getAbsenceTrend(user, from, to, grouping, filters);
        }
      }
    }
    // Mỗi kỳ: đếm + đọc lịch sử duyệt, rồi mỗi bộ lọc 2 câu bảng phạm vi + 4 cách gộp xu hướng.
    expect(sent()).toHaveLength(PERIODS.length * (2 + FILTERS.length * (2 + 4)));
    expectScoped(user);
  });

  it("xếp hạng nghỉ và báo cáo chuyên sâu: đúng phạm vi, không có quyền thì không truy vấn", async () => {
    for (const [fromDate, toDate] of PERIODS) {
      for (const statusFilters of FILTERS) {
        const ranking = await getLeaveRanking(user, { fromDate, toDate, statusFilters, limit: 10 });
        const report = await getHrAdvancedReport(user, fromDate, toDate, statusFilters);
        if (!canView) {
          expect(ranking).toEqual({ items: [], total: 0 });
          expect(report).toEqual(emptyHrAdvancedReport);
        }
      }
    }
    expect(sent()).toHaveLength(canView ? PERIODS.length * FILTERS.length * (1 + 4) : 0);
    expectScoped(user);
  });

  it("số liệu và hoạt động cá nhân: chỉ đơn của chính mình, kể cả vai trò xem toàn công ty", async () => {
    for (const [from, to] of PERIODS) await getDashboardStats(user, from, to);
    dbQuery.mockResolvedValue({ rows: [] });
    await getRecentActivities(user);
    expect(sent()).toHaveLength(PERIODS.length * 2 + 2);
    for (const [sql, params] of sent()) {
      expect(sql).toContain("WHERE employee_id = $1");
      expect(params[0]).toBe("viewer");
    }
  });
});

it("chỉ xét `roles`; `role` (vai trò hiển thị) không cho thêm quyền xem báo cáo chuyên sâu", () => {
  expect(canViewAdvancedReport(makeUser("u", ["STAFF"], { role: "ADMIN" }))).toBe(false);
});
