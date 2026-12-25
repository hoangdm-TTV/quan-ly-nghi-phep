import { beforeEach, describe, expect, it, vi } from "vitest";

const { dbQuery } = vi.hoisted(() => ({ dbQuery: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/db/pool", () => ({ query: dbQuery }));

import { LEAVE_RECIPIENTS, OUT_OFFICE_RECIPIENTS } from "@/lib/notifications/recipients";
import type {
  LeaveEvent,
  LeaveInfo,
  OutOfficeEvent,
  OutOfficeInfo,
  RecipientContext,
} from "@/lib/notifications/types";
import { makeLeave, makeOutOffice } from "./notification-fixtures";

type Person = { roles: string[]; active?: boolean; leadsTeamOf?: string[] };

/** nv: nhân viên; tn/tn2: Trưởng nhóm của nv. Người "cu" đã nghỉ việc, không bao giờ nhận. */
const basePeople: Record<string, Person> = {
  nv: { roles: ["STAFF"] },
  ql: { roles: ["MANAGER"] },
  tn: { roles: ["TEAM_LEAD"], leadsTeamOf: ["nv"] },
  tn2: { roles: ["TEAM_LEAD"], leadsTeamOf: ["nv"] },
  gd: { roles: ["DIRECTOR"] },
  gd2: { roles: ["DIRECTOR"] },
  kt: { roles: ["ACCOUNTANT"] },
  kt2: { roles: ["ACCOUNTANT"] },
  bv: { roles: ["SECURITY"] },
  cu: {
    roles: ["MANAGER", "DIRECTOR", "ACCOUNTANT", "SECURITY", "TEAM_LEAD"],
    active: false,
    leadsTeamOf: ["nv"],
  },
};
let people: Record<string, Person>;

/** DB giả: hiểu đúng 4 câu truy vấn của recipients.ts, câu lạ thì báo lỗi. */
function fakeQuery(sql: string, [param]: string[]) {
  let match: (id: string, person: Person) => boolean;
  if (sql.includes("JOIN team_leads"))
    match = (id, p) =>
      p.roles.includes("TEAM_LEAD") && id !== param && !!p.leadsTeamOf?.includes(param);
  else if (sql.includes("$1 = ANY(roles)")) match = (_, p) => p.roles.includes(param);
  else if (sql.includes("roles && ARRAY['MANAGER', 'DIRECTOR']"))
    match = (id, p) => id === param && p.roles.some((r) => r === "MANAGER" || r === "DIRECTOR");
  else if (sql.includes("WHERE id = $1")) match = (id) => id === param;
  else throw new Error(`Câu truy vấn lạ: ${sql}`);
  expect(sql).toContain("is_active = TRUE");
  expect(sql).toContain("employment_status = 'ACTIVE'");
  const rows = Object.entries(people)
    .filter(([id, person]) => person.active !== false && match(id, person))
    .map(([id]) => ({ id }));
  return Promise.resolve({ rows });
}

beforeEach(() => {
  people = structuredClone(basePeople);
  dbQuery.mockReset().mockImplementation(fakeQuery);
});

const leave = async (event: LeaveEvent, extra: Partial<LeaveInfo> = {}) =>
  (await LEAVE_RECIPIENTS[event](makeLeave(extra), { actorId: null })).sort();
const outOffice = async (
  event: OutOfficeEvent,
  extra: Partial<OutOfficeInfo> = {},
  context: Partial<RecipientContext> = {},
) =>
  (await OUT_OFFICE_RECIPIENTS[event](makeOutOffice(extra), { actorId: null, ...context })).sort();

describe("người duyệt đơn nghỉ phép", () => {
  it.each<[string, Partial<LeaveInfo>, string[]]>([
    ["đơn thường → quản lý trực tiếp", {}, ["ql"]],
    ["cần Giám đốc → quản lý + mọi Giám đốc", { requires_director_approval: true }, ["gd", "gd2", "ql"]],
    ["quản lý là Giám đốc → không trùng", { requires_director_approval: true, manager_id: "gd" }, ["gd", "gd2"]],
    ["đã qua cấp 1 → chỉ Giám đốc", { status: "APPROVED_BY_LEAD" }, ["gd", "gd2"]],
    ["đã qua cấp 1, chủ đơn là Giám đốc → Giám đốc khác", { status: "APPROVED_BY_LEAD", employee_id: "gd" }, ["gd2"]],
    [
      "đơn của Giám đốc → chỉ quản lý được gán",
      { employee_id: "gd", employee_roles: ["DIRECTOR"], requires_director_approval: true },
      ["ql"],
    ],
    ["chưa gán quản lý → không ai", { manager_id: null }, []],
    ["tự quản lý mình → không ai", { manager_id: "nv" }, []],
    ["quản lý đã nghỉ việc → không ai", { manager_id: "cu" }, []],
    ["chưa gán quản lý, cần Giám đốc → Giám đốc", { manager_id: null, requires_director_approval: true }, ["gd", "gd2"]],
  ])("%s", async (_, extra, expected) => {
    expect(await leave("APPROVERS_REVIEW_NEEDED", extra)).toEqual(expected);
  });
});

describe("người duyệt đơn ra ngoài", () => {
  it.each<[string, string | null, string[], boolean]>([
    ["quản lý trực tiếp", "ql", ["ql"], false],
    ["chưa gán", null, [], false],
    ["tự quản lý mình", "nv", [], false],
    ["đã nghỉ việc: có log", "cu", [], true],
  ])("%s", async (_, manager_id, expected, warns) => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    expect(await outOffice("APPROVERS_REVIEW_NEEDED", { manager_id })).toEqual(expected);
    expect(warn).toHaveBeenCalledTimes(warns ? 1 : 0);
  });
});

describe("Giám đốc nhận để biết khi có đơn mới", () => {
  it.each([
    ["mọi Giám đốc", {}, ["gd", "gd2"]],
    ["trừ Giám đốc là quản lý trực tiếp", { manager_id: "gd" }, ["gd2"]],
    ["trừ chủ đơn", { employee_id: "gd", employee_roles: ["DIRECTOR"] }, ["gd2"]],
  ])("%s", async (_, extra, expected) => {
    expect(await leave("DIRECTORS_NEW_REQUEST", extra)).toEqual(expected);
    expect(await outOffice("DIRECTORS_NEW_REQUEST", extra)).toEqual(expected);
  });

  it("nghỉ phép cần Giám đốc duyệt: không gửi thêm vì đã có thông báo cần duyệt", async () => {
    expect(await leave("DIRECTORS_NEW_REQUEST", { requires_director_approval: true })).toEqual([]);
  });
});

describe("Trưởng nhóm", () => {
  it.each([
    ["TEAM_LEADS_CREATED", ["tn2"]],
    ["TEAM_LEADS_UPDATED", ["tn2"]],
    ["TEAM_LEADS_CANCELLED_BY_EMPLOYEE", ["tn", "tn2"]],
    ["TEAM_LEADS_REVISION_CANCELLED", ["tn", "tn2"]],
    ["TEAM_LEADS_CANCELLED_BY_ACCOUNTANT", ["tn", "tn2"]],
  ] as const)("%s khi tn cũng là quản lý trực tiếp", async (event, expected) => {
    expect(await leave(event, { manager_id: "tn" })).toEqual(expected);
    expect(await outOffice(event, { manager_id: "tn" })).toEqual(expected);
  });

  it("chính Trưởng nhóm nộp đơn thì không tự nhận", async () => {
    people.tn.leadsTeamOf = ["nv", "tn"];
    people.tn2.leadsTeamOf = ["nv", "tn"];
    expect(await leave("TEAM_LEADS_CREATED", { employee_id: "tn" })).toEqual(["tn2"]);
  });
});

describe("người nộp", () => {
  const leaveEvents = Object.keys(LEAVE_RECIPIENTS).filter((e) => e.startsWith("REQUESTER_"));
  const outOfficeEvents = Object.keys(OUT_OFFICE_RECIPIENTS).filter((e) => e.startsWith("REQUESTER_"));
  it.each(leaveEvents)("LEAVE %s", async (event) => {
    expect(await leave(event as LeaveEvent)).toEqual(["nv"]);
  });
  it.each(outOfficeEvents)("OUT_OFFICE %s", async (event) => {
    expect(await outOffice(event as OutOfficeEvent)).toEqual(["nv"]);
  });
});

describe("đi muộn", () => {
  const late = { request_kind: "LATE_ARRIVAL", status: "RECORDED" };
  it.each<[string, Partial<OutOfficeInfo>, string[]]>([
    ["quản lý trực tiếp", late, ["ql"]],
    ["không có quản lý → Giám đốc", { ...late, manager_id: null }, ["gd", "gd2"]],
    ["quản lý đã nghỉ việc → Giám đốc", { ...late, manager_id: "cu" }, ["gd", "gd2"]],
    ["Giám đốc đi muộn, chưa gán quản lý → Giám đốc khác", { ...late, employee_id: "gd", manager_id: null }, ["gd2"]],
    ["loại đơn khác → không ai", { ...late, request_kind: "OUTING" }, []],
    ["chưa ghi nhận → không ai", { ...late, status: "CANCELLED" }, []],
  ])("%s", async (_, extra, expected) => {
    expect(await outOffice("MANAGER_LATE_ARRIVAL", extra)).toEqual(expected);
  });
});

describe("Bảo vệ và Kế toán", () => {
  const departed = { status: "APPROVED", has_departed: true };
  const photo = { status: "COMPLETED", return_method: "PHOTO" };

  it("đơn được duyệt → Bảo vệ đang hoạt động", async () => {
    expect(await outOffice("SECURITY_DEPARTURE_NEEDED")).toEqual(["bv"]);
  });

  it.each([
    ["ACCOUNTANTS_RETURN_NEEDED", departed],
    ["ACCOUNTANTS_RETURN_PHOTO", photo],
  ] as const)("%s: mọi Kế toán, trừ chủ đơn", async (event, extra) => {
    expect(await outOffice(event, extra)).toEqual(["kt", "kt2"]);
    const own = { ...extra, employee_id: "kt", employee_roles: ["ACCOUNTANT"], approver_id: "ql" };
    expect(await outOffice(event, own)).toEqual(["kt2"]);

    delete people.kt2; // chủ đơn là Kế toán duy nhất → người đã duyệt đơn
    expect(await outOffice(event, own)).toEqual(["ql"]);
    expect(await outOffice(event, { ...own, approver_id: "tn" })).toEqual([]);
    expect(await outOffice(event, { ...own, approver_id: null })).toEqual([]);
  });

  it.each([
    { ...departed, has_departed: false },
    { ...departed, status: "COMPLETED" },
    { ...departed, request_kind: "EARLY_DEPARTURE" },
  ])("chưa tới bước xác nhận về: %o", async (extra) => {
    expect(await outOffice("ACCOUNTANTS_RETURN_NEEDED", extra)).toEqual([]);
  });

  it("không về bằng ảnh thì không báo ảnh", async () => {
    expect(await outOffice("ACCOUNTANTS_RETURN_PHOTO", { return_method: null })).toEqual([]);
  });
});

describe("đơn về sớm bị hủy / đổi", () => {
  it("hủy: quản lý, người duyệt, Trưởng nhóm, Bảo vệ; không trùng, trừ người nộp", async () => {
    expect(
      await outOffice("OTHERS_EARLY_DEPARTURE_CANCELLED", { manager_id: "tn", approver_id: "gd" }),
    ).toEqual(["bv", "gd", "tn", "tn2"]);
    expect(
      await outOffice("OTHERS_EARLY_DEPARTURE_CANCELLED", { manager_id: null, approver_id: "nv" }),
    ).toEqual(["bv", "tn", "tn2"]);
  });

  it("đổi sang ra ngoài: không gửi quản lý", async () => {
    expect(await outOffice("OTHERS_EARLY_DEPARTURE_CONVERTED", { approver_id: "ql" })).toEqual([
      "bv",
      "tn",
      "tn2",
    ]);
  });
});

describe("Trưởng nhóm hủy đơn", () => {
  it.each([
    [true, ["bv", "ql", "tn2"]],
    [false, ["ql", "tn2"]],
  ])("trừ người hủy và người nộp; báo Bảo vệ = %s", async (includeSecurity, expected) => {
    expect(
      await outOffice("OTHERS_CANCELLED_BY_TEAM_LEAD", {}, { actorId: "tn", includeSecurity }),
    ).toEqual(expected);
  });
});
