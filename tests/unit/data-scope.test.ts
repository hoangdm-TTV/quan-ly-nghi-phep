import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SafeUser, UserRole } from "@/lib/types/user";
import { makeUser } from "./helpers";

const { getSessionId, getUserBySession, requestHeaders } = vi.hoisted(() => ({
  requestHeaders: new Headers(),
  getSessionId: vi.fn(),
  getUserBySession: vi.fn(),
}));
vi.mock("@/lib/auth/session", () => ({ getSessionIdFromCookie: getSessionId }));
vi.mock("@/lib/db/queries/users", () => ({ getSafeUserBySessionId: getUserBySession }));
vi.mock("next/headers", () => ({ headers: async () => requestHeaders }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

import { buildReportDataScope, getUserDataScopeLabel } from "@/lib/auth/data-scope";
import { canAccessUserData, getCurrentUser, requireAuth } from "@/lib/auth/permissions";

/** Người xem ở phòng d1, team t1; nếu là Trưởng nhóm thì phụ trách t1 và t9. */
const viewer = (roles: UserRole[], extra: Partial<SafeUser> = {}) =>
  makeUser("viewer", roles, {
    department_id: "d1", department_name: "Kỹ thuật", team_id: "t1",
    led_team_ids: ["t1", "t9"], led_team_names: ["Team 1", "Team 9"], ...extra,
  });

const targets = {
  "cùng team": makeUser("x1", ["STAFF"], { department_id: "d1", team_id: "t1" }),
  "cùng phòng, khác team": makeUser("x2", ["STAFF"], { department_id: "d1", team_id: "t2" }),
  "team phụ trách ở phòng khác": makeUser("x3", ["STAFF"], { department_id: "d9", team_id: "t9" }),
  "phòng khác": makeUser("x4", ["STAFF"], { department_id: "d9", team_id: "t8" }),
  "chưa có phòng/team": makeUser("x5", ["STAFF"]),
};
type Target = keyof typeof targets;
const ALL = Object.keys(targets) as Target[];
const TEAM: Target[] = ["cùng team", "team phụ trách ở phòng khác"];
const DEPARTMENT: Target[] = ["cùng team", "cùng phòng, khác team"];

const EVERYONE = { whereSql: "TRUE", params: [] };
const SELF = { whereSql: "(u.id = $1)", params: ["viewer"] };
const TEAM_SCOPE = {
  whereSql: "(u.id = $1 OR u.team_id = ANY($2::uuid[]))", params: ["viewer", ["t1", "t9"]],
};
const DEPARTMENT_SCOPE = {
  whereSql: "(u.id = $1 OR u.department_id = $2)", params: ["viewer", "d1"],
};
const DEPARTMENT_AND_TEAM_SCOPE = {
  whereSql: "(u.id = $1 OR u.department_id = $2 OR u.team_id = ANY($3::uuid[]))",
  params: ["viewer", "d1", ["t1", "t9"]],
};
const ACCOUNTANT_LABEL = "Toàn công ty (đối soát và xác nhận đơn ra ngoài)";

const matrix: Array<[UserRole[], Target[], { whereSql: string; params: unknown[] }, string]> = [
  [["STAFF"], [], SELF, "Cá nhân"],
  [["SECURITY"], [], SELF, "Cá nhân"],
  [["TEAM_LEAD"], TEAM, TEAM_SCOPE, "Team: Team 1, Team 9"],
  [["MANAGER"], DEPARTMENT, DEPARTMENT_SCOPE, "Phòng ban: Kỹ thuật"],
  [["DIRECTOR"], ALL, EVERYONE, "Toàn công ty"],
  [["ACCOUNTANT"], ALL, EVERYONE, ACCOUNTANT_LABEL],
  [["ADMIN"], ALL, EVERYONE, "Toàn công ty"],
  // Nhiều vai trò: hợp các phạm vi, không phụ thuộc vai trò nào đứng đầu (vai trò chính).
  [["STAFF", "TEAM_LEAD"], TEAM, TEAM_SCOPE, "Team: Team 1, Team 9"],
  [["STAFF", "MANAGER"], DEPARTMENT, DEPARTMENT_SCOPE, "Phòng ban: Kỹ thuật"],
  [["TEAM_LEAD", "MANAGER"], [...DEPARTMENT, "team phụ trách ở phòng khác"], DEPARTMENT_AND_TEAM_SCOPE,
    "Phòng ban: Kỹ thuật · Team: Team 1, Team 9"],
  [["TEAM_LEAD", "ACCOUNTANT"], ALL, EVERYONE, ACCOUNTANT_LABEL],
  [["STAFF", "DIRECTOR"], ALL, EVERYONE, "Toàn công ty"],
  [["ACCOUNTANT", "ADMIN"], ALL, EVERYONE, "Toàn công ty"],
];

describe.each(matrix)("ma trận phạm vi dữ liệu: %j", (roles, visible, scope, label) => {
  it.each(ALL)("canAccessUserData: %s", (target) => {
    expect(canAccessUserData(viewer(roles), targets[target])).toBe(visible.includes(target));
  });
  it("luôn xem được dữ liệu của chính mình", () => {
    expect(canAccessUserData(viewer(roles), viewer(roles))).toBe(true);
  });
  it("buildReportDataScope và nhãn phạm vi", () => {
    expect(buildReportDataScope(viewer(roles))).toEqual(scope);
    expect(getUserDataScopeLabel(viewer(roles))).toBe(label);
  });
});

describe("trường hợp biên", () => {
  it("Trưởng phòng chưa có phòng ban: chỉ thấy mình, không thấy người cũng chưa có phòng", () => {
    const manager = viewer(["MANAGER"], { department_id: null });
    expect(buildReportDataScope(manager)).toEqual(SELF);
    expect(canAccessUserData(manager, targets["chưa có phòng/team"])).toBe(false);
    expect(getUserDataScopeLabel(manager)).toBe("Cá nhân");
  });

  it("Trưởng nhóm chưa phụ trách team nào: thuộc team không có nghĩa là phụ trách", () => {
    for (const led_team_ids of [[], undefined]) {
      const lead = viewer(["TEAM_LEAD"], { led_team_ids });
      expect(buildReportDataScope(lead)).toEqual(SELF);
      expect(canAccessUserData(lead, targets["cùng team"])).toBe(false);
    }
  });

  it("còn dòng team_leads nhưng đã mất vai trò TEAM_LEAD thì không có quyền", () => {
    expect(buildReportDataScope(viewer(["STAFF"]))).toEqual(SELF);
  });

  it("chỉ xét `roles`; `role` (vai trò hiển thị) không cho thêm quyền", () => {
    const user = viewer(["STAFF"], { role: "ADMIN" });
    expect(buildReportDataScope(user)).toEqual(SELF);
    expect(canAccessUserData(user, targets["phòng khác"])).toBe(false);
  });

  it("quản lý trực tiếp xem được đơn của người khác phòng/team; vai trò không duyệt đơn thì không", () => {
    const report = { ...targets["phòng khác"], manager_id: "viewer" };
    expect(canAccessUserData(viewer(["MANAGER"]), report)).toBe(true);
    expect(canAccessUserData(viewer(["TEAM_LEAD"]), report)).toBe(true);
    expect(canAccessUserData(viewer(["STAFF"]), report)).toBe(false);
    expect(canAccessUserData(viewer(["SECURITY"]), report)).toBe(false);
  });

  it("alias được áp vào mọi điều kiện", () => {
    expect(buildReportDataScope(viewer(["TEAM_LEAD", "MANAGER"]), "emp").whereSql).toBe(
      "(emp.id = $1 OR emp.department_id = $2 OR emp.team_id = ANY($3::uuid[]))",
    );
  });
});

describe("getCurrentUser / requireAuth", () => {
  beforeEach(() => {
    getSessionId.mockReset().mockResolvedValue("token");
    getUserBySession.mockReset();
  });

  it("tài khoản đang hoạt động", async () => {
    const user = makeUser("u", ["STAFF"]);
    getUserBySession.mockResolvedValue(user);
    expect(await getCurrentUser()).toEqual(user);
    expect(await requireAuth()).toEqual(user);
  });

  it("không có cookie: không truy vấn DB, chuyển về /login", async () => {
    getSessionId.mockResolvedValue(undefined);
    expect(await getCurrentUser()).toBeNull();
    expect(getUserBySession).not.toHaveBeenCalled();
    await expect(requireAuth()).rejects.toThrow("REDIRECT /login");
  });

  it("nhớ trang đang mở để đăng nhập xong quay lại", async () => {
    getSessionId.mockResolvedValue(undefined);
    requestHeaders.set("x-app-path", "/leave/123?tab=mine");
    try {
      await expect(requireAuth()).rejects.toThrow("REDIRECT /login?next=%2Fleave%2F123%3Ftab%3Dmine");
    } finally {
      requestHeaders.delete("x-app-path");
    }
  });

  it.each<[string, SafeUser | null]>([
    ["phiên hết hạn", null],
    ["bị khoá", makeUser("u", ["ADMIN"], { is_active: false })],
    ["tạm ngưng", makeUser("u", ["ADMIN"], { employment_status: "SUSPENDED" })],
    ["nghỉ việc", makeUser("u", ["ADMIN"], { employment_status: "TERMINATED" })],
  ])("%s → coi như chưa đăng nhập", async (_name, user) => {
    getUserBySession.mockResolvedValue(user);
    expect(await getCurrentUser()).toBeNull();
    await expect(requireAuth()).rejects.toThrow("REDIRECT /login");
  });
});
