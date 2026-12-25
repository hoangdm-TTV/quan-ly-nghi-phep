import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { pool } from "@/lib/db/pool";
import * as leave from "@/lib/leave/actions";
import * as outOffice from "@/lib/out-office/actions";
import {
  LEAVE_DATE, PNG_BYTES, actAs, createWorld, form, ids, newLeave, newOutOffice, snapshot, statusOf,
  type Table, type UserKey,
} from "./support/world";

type Action = (prev: null, data: FormData) => Promise<{ success?: boolean; error?: string }>;

const REASON = "Lý do kiểm thử";
const leaveEdit = {
  startDate: LEAVE_DATE, endDate: LEAVE_DATE, contactPhone: "0911111111", reason: "Nội dung đã sửa",
};
const outOfficeEdit = {
  requestDate: LEAVE_DATE, startTime: "13:00", endTime: "14:00", reasonType: "WORK", reason: "Nội dung đã sửa",
};
const png = () => new File([PNG_BYTES], "anh.png", { type: "image/png" });

/** Gọi action, đòi hỏi bị từ chối đúng lý do VÀ database không đổi. */
async function expectDenied(
  actor: UserKey, action: Action, table: Table, requestId: string,
  fields: Record<string, string | Blob>, message: string,
) {
  const before = await snapshot(table, requestId);
  expect(before).toBeDefined();
  actAs(actor);
  const result = await action(null, form({ requestId, ...fields }));
  expect(result.success).toBeFalsy();
  expect(result.error).toContain(message);
  expect(await snapshot(table, requestId)).toEqual(before);
}

async function run(actor: UserKey, action: Action, requestId: string, fields: Record<string, string> = {}) {
  actAs(actor);
  return action(null, form({ requestId, ...fields }));
}

beforeAll(createWorld);
afterAll(() => pool.end());

describe("chưa đăng nhập", () => {
  it.each<[string, Action]>([
    ["duyệt đơn nghỉ", leave.approveLeaveRequestAction],
    ["huỷ đơn nghỉ", leave.cancelPendingLeaveRequestAction],
    ["duyệt đơn ra ngoài", outOffice.approveOutOfficeRequestAction],
    ["huỷ đơn ra ngoài", outOffice.cancelPendingOutOfficeRequestAction],
  ])("%s → chuyển về /login", async (_name, action) => {
    actAs(null);
    await expect(action(null, form({ requestId: ids.staffA }))).rejects.toThrow("REDIRECT /login");
  });

  it("phiên còn hạn nhưng tài khoản bị khoá → chuyển về /login", async () => {
    const id = await newLeave("staffB");
    await pool.query("UPDATE users SET is_active = FALSE WHERE id = $1", [ids.managerB]);
    try {
      await expect(run("managerB", leave.approveLeaveRequestAction, id)).rejects.toThrow("REDIRECT /login");
      expect(await statusOf("leave_requests", id)).toBe("PENDING");
    } finally {
      await pool.query("UPDATE users SET is_active = TRUE WHERE id = $1", [ids.managerB]);
    }
  });
});

describe("sửa hoặc huỷ đơn của người khác", () => {
  // Kể cả người có quyền duyệt/xem đơn cũng không được sửa hay huỷ thay chủ đơn.
  const others: UserKey[] = ["peerA", "leadA", "managerA", "director", "accountant", "admin"];

  it.each(others)("%s không sửa/huỷ được đơn nghỉ đang chờ", async (actor) => {
    const id = await newLeave("staffA");
    await expectDenied(actor, leave.updatePendingLeaveRequestAction, "leave_requests", id, leaveEdit, "của chính bạn");
    await expectDenied(actor, leave.cancelPendingLeaveRequestAction, "leave_requests", id, {}, "của chính bạn");
  });

  it.each(others)("%s không sửa/huỷ được đơn ra ngoài đang chờ", async (actor) => {
    const id = await newOutOffice("staffA");
    await expectDenied(actor, outOffice.updatePendingOutOfficeRequestAction, "out_office_requests", id, outOfficeEdit, "của chính bạn");
    await expectDenied(actor, outOffice.cancelPendingOutOfficeRequestAction, "out_office_requests", id, {}, "của chính bạn");
  });

  it("không gửi cập nhật cho đơn nghỉ đã hoàn tất của người khác", async () => {
    const id = await newLeave("staffA", { status: "COMPLETED" });
    await expectDenied("peerA", leave.updatePendingLeaveRequestAction, "leave_requests", id, leaveEdit, "của chính bạn");
  });

  it("không huỷ/đổi đơn về sớm đã duyệt của người khác", async () => {
    const id = await newOutOffice("staffA", {
      request_kind: "EARLY_DEPARTURE", reason_type: "NOT_APPLICABLE", start_time: "15:00", end_time: "18:00",
      estimated_hours: 3, status: "APPROVED",
    });
    await expectDenied("peerA", outOffice.cancelApprovedEarlyDepartureAction, "out_office_requests", id, { cancelReason: REASON }, "của chính bạn");
    await expectDenied("peerA", outOffice.convertEarlyDepartureToOutingAction, "out_office_requests", id, { endTime: "16:00", reasonType: "WORK" }, "của chính bạn");
  });

  it("không nộp giấy hoặc ảnh xác nhận về thay người khác", async () => {
    const leaveId = await newLeave("staffA", { status: "WAITING_FOR_DOC" });
    await expectDenied("peerA", leave.uploadLeaveDocumentAction, "leave_requests", leaveId, { documentFile: png() }, "Chỉ người tạo đơn");
    const outId = await newOutOffice("staffA", { status: "APPROVED", actual_departure_at: new Date() });
    await expectDenied("peerA", outOffice.confirmReturnByPhotoAction, "out_office_requests", outId, { photo: png() }, "không còn chờ xác nhận");
  });

  it("chỉ Kế toán huỷ được đơn đã hoàn tất, và không huỷ được đơn của chính mình", async () => {
    const leaveId = await newLeave("staffA", { status: "COMPLETED" });
    const outId = await newOutOffice("staffA", { status: "COMPLETED" });
    for (const actor of ["staffA", "peerA", "leadA", "managerA", "director", "admin"] as const) {
      await expectDenied(actor, leave.cancelCompletedLeaveRequestAction, "leave_requests", leaveId, { cancelReason: REASON }, "Chỉ Kế toán");
      await expectDenied(actor, outOffice.cancelCompletedOutOfficeRequestAction, "out_office_requests", outId, { cancelReason: REASON }, "Chỉ Kế toán");
    }
    const own = await newLeave("accountant", { status: "COMPLETED" });
    await expectDenied("accountant", leave.cancelCompletedLeaveRequestAction, "leave_requests", own, { cancelReason: REASON }, "không thể tự huỷ");
    const pending = await newLeave("staffA");
    await expectDenied("accountant", leave.cancelCompletedLeaveRequestAction, "leave_requests", pending, { cancelReason: REASON }, "đã hoàn tất");
  });

  it("Trưởng nhóm khác, Trưởng phòng, Admin không dùng được quyền huỷ đơn của Trưởng nhóm", async () => {
    const id = await newOutOffice("staffA");
    for (const actor of ["leadB", "managerA", "admin", "peerA"] as const) {
      await expectDenied(actor, outOffice.cancelOutOfficeByTeamLeadAction, "out_office_requests", id, { cancelReason: REASON }, "Chỉ Trưởng nhóm phụ trách");
    }
  });

  it("đối chứng: chủ đơn sửa rồi huỷ được đơn của mình", async () => {
    // Đơn riêng của staffB để không trùng ngày với các đơn staffA ở trên.
    await pool.query("DELETE FROM leave_requests WHERE employee_id = $1", [ids.staffB]);
    const leaveId = await newLeave("staffB");
    expect(await run("staffB", leave.updatePendingLeaveRequestAction, leaveId, leaveEdit)).toEqual({ success: true });
    expect((await snapshot("leave_requests", leaveId)).row.reason).toBe(leaveEdit.reason);
    expect(await run("staffB", leave.cancelPendingLeaveRequestAction, leaveId)).toMatchObject({ success: true });
    expect(await statusOf("leave_requests", leaveId)).toBeUndefined();

    const outId = await newOutOffice("staffB");
    expect(await run("staffB", outOffice.updatePendingOutOfficeRequestAction, outId, outOfficeEdit)).toEqual({ success: true });
    expect(await run("staffB", outOffice.cancelPendingOutOfficeRequestAction, outId)).toEqual({ success: true });
    expect(await statusOf("out_office_requests", outId)).toBeUndefined();
  });
});

describe("duyệt/từ chối đơn ngoài phạm vi", () => {
  it.each<[UserKey, string]>([
    ["staffB", "không có quyền"],
    ["leadA", "không có quyền"],
    ["accountant", "không có quyền"],
    ["security", "không có quyền"],
    ["managerB", "không được gán cho bạn"],
  ])("đơn nghỉ của phòng A: %s bị chặn", async (actor, message) => {
    const id = await newLeave("staffA");
    await expectDenied(actor, leave.approveLeaveRequestAction, "leave_requests", id, {}, message);
    await expectDenied(actor, leave.rejectLeaveRequestAction, "leave_requests", id, { rejectionReason: REASON }, message);
  });

  it.each<[UserKey, string]>([
    ["staffB", "không có quyền"],
    ["accountant", "không có quyền"],
    ["security", "không có quyền"],
    ["managerB", "không được gán cho bạn"],
    ["leadB", "không thuộc team"],
    ["accountantLeadB", "không thuộc team"],
  ])("đơn ra ngoài của phòng A: %s bị chặn", async (actor, message) => {
    const id = await newOutOffice("staffA");
    await expectDenied(actor, outOffice.approveOutOfficeRequestAction, "out_office_requests", id, {}, message);
    await expectDenied(actor, outOffice.rejectOutOfficeRequestAction, "out_office_requests", id, { rejectionReason: REASON }, message);
  });

  it("Trưởng nhóm không duyệt đơn ra ngoài của team khác trong cùng phòng", async () => {
    const id = await newOutOffice("staffA2");
    await expectDenied("leadA", outOffice.approveOutOfficeRequestAction, "out_office_requests", id, {}, "không thuộc team");
  });

  it("phạm vi duyệt theo quản lý trực tiếp, KHÔNG theo phòng ban", async () => {
    // crossStaff thuộc phòng B, quản lý trực tiếp là Trưởng phòng A.
    const leaveId = await newLeave("crossStaff");
    await expectDenied("managerB", leave.approveLeaveRequestAction, "leave_requests", leaveId, {}, "không được gán cho bạn");
    expect(await run("managerA", leave.approveLeaveRequestAction, leaveId)).toEqual({ success: true });
    const outId = await newOutOffice("crossStaff");
    await expectDenied("managerB", outOffice.approveOutOfficeRequestAction, "out_office_requests", outId, {}, "không được gán cho bạn");
    expect(await run("managerA", outOffice.approveOutOfficeRequestAction, outId)).toEqual({ success: true });
  });

  it("đối chứng: đúng người phụ trách thì duyệt được", async () => {
    const leaveId = await newLeave("staffA");
    expect(await run("managerA", leave.approveLeaveRequestAction, leaveId)).toEqual({ success: true });
    for (const actor of ["leadA", "managerA", "director", "admin"] as const) {
      const id = await newOutOffice("staffA");
      expect(await run(actor, outOffice.approveOutOfficeRequestAction, id)).toEqual({ success: true });
      expect(await statusOf("out_office_requests", id)).toBe("APPROVED");
    }
  });

  it("Giám đốc không xử lý đơn nghỉ/ra ngoài của Giám đốc khác", async () => {
    const leaveId = await newLeave("director2");
    await expectDenied("director", leave.approveLeaveRequestAction, "leave_requests", leaveId, {}, "không được gán cho bạn");
    const outId = await newOutOffice("director2");
    await expectDenied("director", outOffice.approveOutOfficeRequestAction, "out_office_requests", outId, {}, "không được gán cho bạn");
    await expectDenied("director", outOffice.rejectOutOfficeRequestAction, "out_office_requests", outId, { rejectionReason: REASON }, "không được gán cho bạn");
    expect(await run("admin", outOffice.approveOutOfficeRequestAction, outId)).toEqual({ success: true });
  });
});

describe("tự duyệt đơn của chính mình", () => {
  it.each(["managerA", "director", "admin"] as const)("%s không tự duyệt/từ chối đơn nghỉ", async (actor) => {
    const id = await newLeave(actor);
    await expectDenied(actor, leave.approveLeaveRequestAction, "leave_requests", id, {}, "tự phê duyệt");
    await expectDenied(actor, leave.rejectLeaveRequestAction, "leave_requests", id, { rejectionReason: REASON }, "tự phê duyệt");
  });

  it.each(["leadA", "managerA", "director", "admin"] as const)("%s không tự duyệt/từ chối đơn ra ngoài", async (actor) => {
    const id = await newOutOffice(actor);
    await expectDenied(actor, outOffice.approveOutOfficeRequestAction, "out_office_requests", id, {}, "tự phê duyệt");
    await expectDenied(actor, outOffice.rejectOutOfficeRequestAction, "out_office_requests", id, { rejectionReason: REASON }, "đơn của chính mình");
  });

  it("vẫn bị chặn khi manager_id trỏ về chính mình", async () => {
    await pool.query("UPDATE users SET manager_id = id WHERE id = $1", [ids.managerA]);
    try {
      const id = await newLeave("managerA");
      await expectDenied("managerA", leave.approveLeaveRequestAction, "leave_requests", id, {}, "tự phê duyệt");
    } finally {
      await pool.query("UPDATE users SET manager_id = $2 WHERE id = $1", [ids.managerA, ids.director]);
    }
  });

  it("không tự xác nhận giờ ra hoặc giờ về của mình", async () => {
    const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
    const departure = await newOutOffice("security", { status: "APPROVED", request_date: today });
    await expectDenied("security", outOffice.confirmOutOfficeDepartureAction, "out_office_requests", departure, {}, "Không thể tự xác nhận");
    for (const actor of ["accountant", "admin"] as const) {
      const back = await newOutOffice(actor, { status: "APPROVED", request_date: today, actual_departure_at: new Date() });
      await expectDenied(actor, outOffice.confirmOutOfficeReturnAction, "out_office_requests", back, {}, "không có quyền xác nhận");
    }
  });
});

describe("duyệt 2 lần", () => {
  it("đơn nghỉ 1 cấp: người khác hay chính người đó duyệt/từ chối lại đều bị chặn", async () => {
    const id = await newLeave("staffA");
    expect(await run("managerA", leave.approveLeaveRequestAction, id)).toEqual({ success: true });
    // Đơn không có chữ ký người nộp (kiểu cũ) → chờ nộp giấy.
    expect(await statusOf("leave_requests", id)).toBe("WAITING_FOR_DOC");
    for (const actor of ["managerA", "director", "admin"] as const) {
      await expectDenied(actor, leave.approveLeaveRequestAction, "leave_requests", id, {}, "không thể thực hiện phê duyệt tiếp");
      await expectDenied(actor, leave.rejectLeaveRequestAction, "leave_requests", id, { rejectionReason: REASON }, "không thể thực hiện phê duyệt tiếp");
    }
  });

  it("đơn nghỉ 2 cấp: Trưởng phòng không duyệt được cả hai cấp", async () => {
    const id = await newLeave("staffA", { duration_days: 2, requires_director_approval: true });
    expect(await run("managerA", leave.approveLeaveRequestAction, id)).toEqual({ success: true });
    expect(await statusOf("leave_requests", id)).toBe("APPROVED_BY_LEAD");
    await expectDenied("managerA", leave.approveLeaveRequestAction, "leave_requests", id, {}, "chỉ Giám đốc");
    expect(await run("director", leave.approveLeaveRequestAction, id)).toEqual({ success: true });
    await expectDenied("director", leave.approveLeaveRequestAction, "leave_requests", id, {}, "không thể thực hiện phê duyệt tiếp");
  });

  it("đơn ra ngoài đã duyệt hoặc đã từ chối thì không xử lý lại", async () => {
    const id = await newOutOffice("staffA");
    expect(await run("leadA", outOffice.approveOutOfficeRequestAction, id)).toEqual({ success: true });
    for (const actor of ["leadA", "managerA", "admin"] as const) {
      await expectDenied(actor, outOffice.approveOutOfficeRequestAction, "out_office_requests", id, {}, "không thể thực hiện phê duyệt");
      await expectDenied(actor, outOffice.rejectOutOfficeRequestAction, "out_office_requests", id, { rejectionReason: REASON }, "Không thể từ chối");
    }
    const rejected = await newOutOffice("staffA");
    expect(await run("leadA", outOffice.rejectOutOfficeRequestAction, rejected, { rejectionReason: REASON })).toEqual({ success: true });
    await expectDenied("managerA", outOffice.approveOutOfficeRequestAction, "out_office_requests", rejected, {}, "không thể thực hiện phê duyệt");
  });

  it.each<[Table, Action, UserKey]>([
    ["leave_requests", leave.approveLeaveRequestAction, "managerA"],
    ["out_office_requests", outOffice.approveOutOfficeRequestAction, "leadA"],
  ])("%s: hai lượt duyệt cùng lúc chỉ một lượt thành công", async (table, action, actor) => {
    const id = await (table === "leave_requests" ? newLeave("staffA") : newOutOffice("staffA"));
    // Giữ khoá dòng để chắc chắn cả hai lượt cùng đang chờ rồi mới thả.
    const blocker = await pool.connect();
    let results: Array<{ success?: boolean; error?: string }>;
    try {
      await blocker.query("BEGIN");
      await blocker.query(`SELECT 1 FROM ${table} WHERE id = $1 FOR UPDATE`, [id]);
      actAs(actor);
      const both = Promise.all([action(null, form({ requestId: id })), action(null, form({ requestId: id }))]);
      await vi.waitFor(async () => {
        const waiting = await pool.query<{ n: number }>(
          `SELECT COUNT(*)::int AS n FROM pg_stat_activity
            WHERE datname = current_database() AND wait_event_type = 'Lock'`,
        );
        expect(waiting.rows[0].n).toBe(2);
      }, 5_000);
      await blocker.query("COMMIT");
      results = await both;
    } finally {
      blocker.release();
    }
    expect(results.filter((r) => r.success)).toHaveLength(1);
    expect(results.filter((r) => r.error?.includes("không thể thực hiện phê duyệt"))).toHaveLength(1);
    expect((await snapshot(table, id)).approvals).toBe(1);
  });
});
