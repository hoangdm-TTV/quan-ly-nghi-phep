import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { GET as getLeaveDocument } from "@/app/api/leave/[id]/document/route";
import { GET as getReturnPhoto } from "@/app/api/out-office/[id]/return-photo/route";
import { GET as getOutOfficeDocument } from "@/app/api/out-office/[id]/document/route";
import { canAccessUserData } from "@/lib/auth/permissions";
import { canApproveOutOfficeRequests } from "@/lib/auth/roles";
import {
  getPendingOutOfficeApprovalCount,
  getPendingOutOfficeRequestsForApprover,
} from "@/lib/out-office/queries";
import { evaluateOutOfficeApproval } from "@/lib/out-office/workflow";
import { buildReportDataScope } from "@/lib/auth/data-scope";
import { pool } from "@/lib/db/pool";
import { getSafeUserById } from "@/lib/db/queries/users";
import {
  PNG_BYTES, USER_KEYS, actAs, createWorld, ids, newLeave, newOutOffice, type UserKey,
} from "./support/world";

const document = {
  document_data: PNG_BYTES, document_mime_type: "image/png", document_file_name: "giay.png",
};
const photo = {
  status: "COMPLETED", return_photo_data: PNG_BYTES, return_photo_type: "image/png",
  return_method: "PHOTO", actual_departure_at: new Date(), actual_return_at: new Date(),
};
type Route = typeof getLeaveDocument;
const download = (route: Route, id: string, actor: UserKey | null) => {
  actAs(actor);
  return route(new Request("http://localhost/api/x"), { params: Promise.resolve({ id }) });
};

beforeAll(createWorld);
afterAll(() => pool.end());

describe.each<[string, Route, (owner: UserKey) => Promise<string>]>([
  ["giấy nghỉ phép (/api/leave/[id]/document)", getLeaveDocument,
    (owner) => newLeave(owner, { ...document, status: "COMPLETED" })],
  ["ảnh xác nhận về (/api/out-office/[id]/return-photo)", getReturnPhoto,
    (owner) => newOutOffice(owner, photo)],
])("tải %s", (_name, route, create) => {
  const allowed: UserKey[] = ["staffA", "leadA", "managerA", "managerALeadB", "director", "director2", "accountant", "accountantLeadB", "admin"];

  it.each(USER_KEYS.map((key) => [key, allowed.includes(key) ? 200 : 404] as const))(
    "đơn của staffA: %s → %i",
    async (actor, status) => {
      const response = await download(route, await create("staffA"), actor);
      expect(response.status).toBe(status);
      const body = Buffer.from(await response.arrayBuffer());
      // 404 giống hệt "không tồn tại": không lộ là đơn có thật.
      expect(body.equals(status === 200 ? PNG_BYTES : Buffer.from("Not found"))).toBe(true);
      expect(response.headers.get("cache-control")).toContain("no-store");
    },
  );

  it("chưa đăng nhập → 401", async () => {
    expect((await download(route, await create("staffA"), null)).status).toBe(401);
  });

  it("id sai định dạng hoặc không tồn tại → 404", async () => {
    expect((await download(route, "khong-phai-uuid", "admin")).status).toBe(404);
    expect((await download(route, "3f2504e0-4f89-41d3-9a0c-0305e82c3301", "admin")).status).toBe(404);
  });

  it("quản lý trực tiếp khác phòng duyệt được đơn thì cũng tải được tệp", async () => {
    const id = await create("crossStaff");
    expect((await download(route, id, "managerA")).status).toBe(200);
    expect((await download(route, id, "staffA")).status).toBe(404);
    expect((await download(route, id, "managerB")).status).toBe(200);
  });
});

describe("tệp của đơn đã huỷ giữ lại để đối chiếu", () => {
  const paper = {
    ...photo, return_photo_data: null, return_photo_type: null, return_document_data: PNG_BYTES,
    return_document_mime_type: "image/png", return_document_file_name: "giay.png",
  };
  it.each<[string, Route, () => Promise<string>]>([
    ["giấy nghỉ phép", getLeaveDocument, () => newLeave("staffA", { ...document, status: "CANCELLED" })],
    ["ảnh xác nhận về", getReturnPhoto, () => newOutOffice("staffA", { ...photo, status: "CANCELLED" })],
    ["giấy xác nhận về", getOutOfficeDocument, () => newOutOffice("staffA", { ...paper, status: "CANCELLED" })],
  ])("%s: người có quyền vẫn tải được, người khác thì không", async (_name, route, create) => {
    const id = await create();
    for (const [actor, status] of [["staffA", 200], ["accountant", 200], ["staffB", 404]] as const) {
      expect((await download(route, id, actor)).status).toBe(status);
    }
  });

  it("giấy của đơn đang chờ duyệt lại vẫn chưa tải được", async () => {
    const id = await newLeave("staffA", { ...document, status: "PENDING" });
    expect((await download(getLeaveDocument, id, "staffA")).status).toBe(404);
  });
});

describe("hàng đợi duyệt đơn ra ngoài khớp quy tắc duyệt", () => {
  it.each(USER_KEYS)("%s: hàng đợi và số đếm trùng với evaluateOutOfficeApproval", async (key) => {
    await pool.query("TRUNCATE out_office_requests");
    for (const owner of USER_KEYS) await newOutOffice(owner);
    const approver = (await getSafeUserById(ids[key]))!;
    const expected: string[] = [];
    for (const owner of USER_KEYS) {
      const applicant = (await getSafeUserById(ids[owner]))!;
      if (canApproveOutOfficeRequests(approver) && evaluateOutOfficeApproval(approver, applicant, "PENDING").allowed) {
        expected.push(owner);
      }
    }
    const queue = await getPendingOutOfficeRequestsForApprover(approver);
    const owners = queue.map((row) => USER_KEYS.find((owner) => ids[owner] === row.employee_id)!);
    expect(owners.sort()).toEqual(expected.sort());
    expect(await getPendingOutOfficeApprovalCount(approver)).toBe(expected.length);
  });
});

describe("buildReportDataScope chạy trên SQL thật", () => {
  // Điều kiện SQL cho danh sách và hàm JS cho từng đơn phải khớp nhau, trừ đúng một ngoại lệ:
  // quản lý trực tiếp khác phòng mở được đơn mình duyệt, nhưng danh sách/báo cáo không mở rộng.
  it.each(USER_KEYS)("%s: danh sách thấy trong SQL khớp canAccessUserData", async (key) => {
    const viewer = (await getSafeUserById(ids[key]))!;
    const scope = buildReportDataScope(viewer);
    const rows = await pool.query<{ id: string }>(`SELECT u.id FROM users u WHERE ${scope.whereSql}`, scope.params);
    const visible = new Set(rows.rows.map((row) => row.id));
    for (const target of USER_KEYS) {
      const targetUser = (await getSafeUserById(ids[target]))!;
      expect({ target, visible: visible.has(ids[target]) }).toEqual({
        target,
        visible: canAccessUserData(viewer, targetUser) && !(key === "managerA" && target === "crossStaff"),
      });
    }
  });
});
