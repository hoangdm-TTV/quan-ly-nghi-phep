/**
 * Hành vi của các server action nghỉ phép trên DB thật: tạo, sửa, cập nhật đơn đã duyệt,
 * duyệt/từ chối, huỷ, nộp giấy, mở ngoại lệ. Phần "bị từ chối quyền" ở actions-denied.test.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { addDays } from "@/lib/date-time";
import { pool } from "@/lib/db/pool";
import * as leave from "@/lib/leave/actions";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import {
  LEAVE_DATE, PNG_BYTES, actAs, createWorld, form, ids, newLeave, snapshot, statusOf, type UserKey,
} from "./support/world";

const SIGNATURE = `data:image/png;base64,${Buffer.concat([PNG_BYTES, Buffer.alloc(110, 7)]).toString("base64")}`;
const THURSDAY = addDays(LEAVE_DATE, 1);
const FRIDAY = addDays(LEAVE_DATE, 2);
const SUNDAY = addDays(LEAVE_DATE, 4);
/** Ngày làm việc gần nhất còn trong thời hạn báo trước 3 ngày. */
const SOON = [1, 2]
  .map((days) => addDays(getVietnamDateOnly(), days))
  .find((date) => new Date(`${date}T00:00:00Z`).getUTCDay() !== 0)!;

const base = {
  startDate: LEAVE_DATE, endDate: LEAVE_DATE, startDayPart: "MORNING", endDayPart: "AFTERNOON",
  contactPhone: "0911111111", reason: "Nghỉ việc gia đình",
};
type Fields = Record<string, string | Blob>;

function create(actor: UserKey, fields: Fields = {}) {
  actAs(actor);
  return leave.createLeaveRequestAction(null, form({ ...base, signatureData: SIGNATURE, ...fields }));
}
async function createOk(actor: UserKey, fields: Fields = {}): Promise<string> {
  await expect(create(actor, fields)).rejects.toThrow("REDIRECT /leave");
  const result = await pool.query<{ id: string }>(
    "SELECT id FROM leave_requests WHERE employee_id = $1 ORDER BY created_at DESC LIMIT 1", [ids[actor]],
  );
  return result.rows[0].id;
}
function update(actor: UserKey, requestId: string, fields: Fields = {}) {
  actAs(actor);
  return leave.updatePendingLeaveRequestAction(null, form({ requestId, ...base, ...fields }));
}
function approve(actor: UserKey, requestId: string) {
  actAs(actor);
  return leave.approveLeaveRequestAction(null, form({ requestId, comment: "Đồng ý" }));
}
function reject(actor: UserKey, requestId: string) {
  actAs(actor);
  return leave.rejectLeaveRequestAction(null, form({ requestId, rejectionReason: "Trùng lịch dự án" }));
}
function cancel(actor: UserKey, requestId: string) {
  actAs(actor);
  return leave.cancelPendingLeaveRequestAction(null, form({ requestId }));
}
function upload(actor: UserKey, requestId: string, file: File) {
  actAs(actor);
  return leave.uploadLeaveDocumentAction(null, form({ requestId, documentFile: file }));
}

async function countLeaves(actor: UserKey) {
  const result = await pool.query("SELECT 1 FROM leave_requests WHERE employee_id = $1", [ids[actor]]);
  return result.rowCount;
}
async function entitle(actor: UserKey, days: number) {
  await pool.query(
    "INSERT INTO leave_entitlements (user_id, leave_year, entitled_days) VALUES ($1, $2, $3)",
    [ids[actor], Number(LEAVE_DATE.slice(0, 4)), days],
  );
}
async function grantException(actor: UserKey, date: string, expired = false) {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO leave_notice_exceptions (employee_id, leave_start_date, granted_by, reason, created_at, expires_at)
     VALUES ($1, $2, $3, 'Việc gấp', NOW() - INTERVAL '2 days', NOW() + $4::interval) RETURNING id`,
    [ids[actor], date, ids.director, expired ? "-1 day" : "1 day"],
  );
  return result.rows[0].id;
}
async function exceptionUse(id: string) {
  return (await pool.query("SELECT used_at, used_request_id FROM leave_notice_exceptions WHERE id = $1", [id])).rows[0];
}
async function changes(requestId: string) {
  const result = await pool.query(
    "SELECT action, actor_id, before_data, after_data FROM request_change_history WHERE request_id = $1 ORDER BY created_at",
    [requestId],
  );
  return result.rows;
}
async function approvals(requestId: string) {
  const result = await pool.query(
    "SELECT approver_id, action, comment FROM approval_history WHERE request_id = $1 ORDER BY created_at", [requestId],
  );
  return result.rows;
}
async function signatures(requestId: string) {
  const result = await pool.query(
    `SELECT signer_role, signer_id, signer_name, signature_data, signed_at
       FROM request_signatures WHERE request_id = $1 ORDER BY signer_role`, [requestId],
  );
  return result.rows;
}

beforeAll(createWorld);
afterAll(() => pool.end());
beforeEach(async () => {
  await pool.query(
    `TRUNCATE leave_requests, leave_notice_exceptions, leave_entitlements, holidays, approval_history,
              request_change_history, request_signatures, notifications CASCADE`,
  );
  await pool.query("UPDATE users SET signature_data = NULL");
});

describe("tạo đơn", () => {
  it("ghi đơn, lịch sử, chữ ký, thông báo rồi chuyển về /leave", async () => {
    const id = await createOk("staffA", { replacementUserId: ids.peerA, handoverNote: "  Bàn giao  ", endDayPart: "MORNING" });
    const { row, notifications } = await snapshot("leave_requests", id);
    const saved = {
      start_date: LEAVE_DATE, end_date: LEAVE_DATE, duration_days: 0.5, day_part: "MORNING",
      start_day_part: "MORNING", end_day_part: "MORNING", requires_director_approval: false,
      replacement_user_id: ids.peerA, handover_note: "Bàn giao", contact_phone: base.contactPhone,
      reason: base.reason, status: "PENDING",
    };
    expect(row).toMatchObject({ ...saved, employee_id: ids.staffA, approver_id: null });
    expect(await changes(id)).toEqual([
      { action: "CREATED", actor_id: ids.staffA, before_data: null, after_data: saved },
    ]);
    expect(await signatures(id)).toMatchObject([
      { signer_role: "APPLICANT", signer_id: ids.staffA, signature_data: SIGNATURE },
    ]);
    expect(notifications).toBeGreaterThan(0);
  });

  it("bỏ trống người thay thế và bàn giao → lưu NULL; đơn 2 ngày cần Giám đốc", async () => {
    const id = await createOk("staffA", { endDate: THURSDAY });
    expect((await snapshot("leave_requests", id)).row).toMatchObject({
      replacement_user_id: null, handover_note: null, duration_days: 2, day_part: "FULL_DAY",
      requires_director_approval: true,
    });
  });

  it.each<[string, () => Fields, string]>([
    ["ngày sai", () => ({ startDate: "2026-02-30" }), "Ngày bắt đầu không hợp lệ (dd/mm/yyyy)"],
    ["lý do ngắn", () => ({ reason: "abc" }), "Lý do nghỉ phép phải có ít nhất 5 ký tự"],
    ["số điện thoại sai", () => ({ contactPhone: "abcdefghij" }), "Số điện thoại liên hệ không hợp lệ."],
    ["kết thúc trước bắt đầu", () => ({ startDate: THURSDAY }), "Ngày kết thúc không được trước ngày bắt đầu."],
    ["năm quá xa", () => ({ endDate: "9999-01-01" }), "Chỉ tạo đơn nghỉ trong khoảng năm"],
    ["buổi ngược", () => ({ startDayPart: "AFTERNOON", endDayPart: "MORNING" }), "Buổi kết thúc không thể trước buổi bắt đầu trong cùng ngày."],
    ["tự thay thế mình", () => ({ replacementUserId: ids.staffA }), "Người thay thế phải là một nhân viên khác."],
    ["không có chữ ký", () => ({ signatureData: "" }), "Bạn chưa ký."],
  ])("từ chối: %s", async (_name, fields, message) => {
    expect((await create("staffA", fields())).error).toContain(message);
    expect(await countLeaves("staffA")).toBe(0);
  });

  it("chưa được gán người duyệt thì không tạo được", async () => {
    expect((await create("admin")).error).toContain("chưa được gán người duyệt");
  });

  it("Chủ nhật được tạo với 0 ngày; chỉ trúng ngày lễ thì bị từ chối", async () => {
    const id = await createOk("staffA", { startDate: SUNDAY, endDate: SUNDAY });
    expect((await snapshot("leave_requests", id)).row.duration_days).toBe(0);
    await pool.query("INSERT INTO holidays (name, start_date, end_date, is_active) VALUES ('Lễ', $1, $1, TRUE)", [LEAVE_DATE]);
    expect((await create("staffA")).error).toContain("không có ngày làm việc hợp lệ");
    // Ngày lễ nằm giữa khoảng nghỉ không bị trừ phép.
    const withHoliday = await createOk("staffA", { endDate: FRIDAY });
    expect((await snapshot("leave_requests", withHoliday)).row.duration_days).toBe(2);
  });

  it("chặn trùng ngày với đơn còn hiệu lực, bỏ qua đơn đã từ chối/huỷ", async () => {
    await newLeave("staffA", { status: "REJECTED" });
    await newLeave("staffA", { status: "CANCELLED" });
    await newLeave("peerA");
    await createOk("staffA");
    const denied = await create("staffA", { startDate: addDays(LEAVE_DATE, -1), endDate: THURSDAY });
    expect(denied).toEqual({
      error: "Bạn đã có một đơn nghỉ phép khác đang chờ xử lý hoặc đã duyệt trong khoảng thời gian này.",
    });
    await createOk("staffA", { startDate: THURSDAY, endDate: THURSDAY });
  });

  it("hai lần gửi cùng lúc chỉ tạo một đơn", async () => {
    const results = await Promise.allSettled([create("staffA"), create("staffA")]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await countLeaves("staffA")).toBe(1);
  });

  it("hạn mức: tính cả ngày đã dùng và đang chờ, vừa đủ thì cho", async () => {
    await entitle("staffA", 3);
    await newLeave("staffA", { status: "COMPLETED", start_date: THURSDAY, end_date: THURSDAY });
    await newLeave("staffA", { status: "PENDING", start_date: FRIDAY, end_date: FRIDAY, duration_days: 0.5 });
    await newLeave("staffA", { status: "REJECTED", start_date: FRIDAY, end_date: FRIDAY });
    const tuesday = addDays(LEAVE_DATE, -1);
    expect(await create("staffA", { startDate: tuesday })).toEqual({
      error: `Số ngày còn khả dụng trong năm ${LEAVE_DATE.slice(0, 4)} là 1.5. Đơn này cần 2 ngày.`,
    });
    await createOk("staffA", { startDate: tuesday, startDayPart: "AFTERNOON" });
  });

  it("gửi sát ngày: cần ngoại lệ còn hạn, dùng một lần", async () => {
    const soon = { startDate: SOON, endDate: SOON };
    expect((await create("staffA", soon)).error).toContain("trước ít nhất 3 ngày");
    await pool.query("DELETE FROM leave_notice_exceptions");
    await grantException("staffA", SOON, true);
    expect((await create("staffA", soon)).error).toContain("trước ít nhất 3 ngày");
    await pool.query("DELETE FROM leave_notice_exceptions");
    const exception = await grantException("staffA", SOON);
    const id = await createOk("staffA", soon);
    expect(await exceptionUse(exception)).toEqual({ used_at: expect.any(Date), used_request_id: id });
  });

  it("lỗi DB giữa chừng: huỷ hết, không mất ngoại lệ, trả thông báo chung", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const exception = await grantException("staffA", SOON);
    const missingUser = "3f0c1f4e-6c1b-4b52-9d8e-0a4b5c6d7e8f";
    expect(await create("staffA", { startDate: SOON, endDate: SOON, replacementUserId: missingUser })).toEqual({
      error: "Không thể tạo đơn nghỉ phép lúc này. Vui lòng thử lại sau.",
    });
    expect(log).toHaveBeenCalledWith("[Create Leave Error]", expect.anything());
    log.mockRestore();
    expect(await countLeaves("staffA")).toBe(0);
    expect((await exceptionUse(exception)).used_at).toBeNull();
  });
});

describe("sửa đơn đang chờ", () => {
  it("ghi nội dung mới, tính lại số ngày, lưu lịch sử trước/sau", async () => {
    const id = await createOk("staffA");
    expect(await update("staffA", id, { endDate: THURSDAY, reason: "Lý do mới" })).toEqual({ success: true });
    expect((await snapshot("leave_requests", id)).row).toMatchObject({
      status: "PENDING", end_date: THURSDAY, duration_days: 2, requires_director_approval: true,
      reason: "Lý do mới", approved_snapshot: null,
    });
    const history = await changes(id);
    expect(history[1]).toMatchObject({
      action: "UPDATED",
      before_data: { id, employee_id: ids.staffA, status: "PENDING", end_date: LEAVE_DATE, duration_days: 1 },
    });
    expect(history[1].after_data).toEqual({
      start_date: LEAVE_DATE, end_date: THURSDAY, duration_days: 2, day_part: "FULL_DAY",
      start_day_part: "MORNING", end_day_part: "AFTERNOON", requires_director_approval: true,
      contact_phone: base.contactPhone, reason: "Lý do mới",
    });
  });

  it("trùng ngày: bỏ qua chính đơn đang sửa, chặn đơn khác", async () => {
    const id = await createOk("staffA");
    await newLeave("staffA", { start_date: THURSDAY, end_date: THURSDAY });
    expect(await update("staffA", id, { endDate: THURSDAY })).toEqual({
      error: "Khoảng ngày mới bị trùng với một đơn khác.",
    });
    expect(await update("staffA", id, { endDayPart: "MORNING" })).toEqual({ success: true });
  });

  it("hạn mức: không tính chính đơn đang sửa", async () => {
    await entitle("staffA", 2);
    const id = await createOk("staffA");
    expect(await update("staffA", id, { endDate: FRIDAY })).toEqual({
      error: `Hạn mức nghỉ phép năm ${LEAVE_DATE.slice(0, 4)} không đủ cho khoảng ngày mới.`,
    });
    expect(await update("staffA", id, { endDate: THURSDAY })).toEqual({ success: true });
  });

  it("báo trước: chỉ xét khi đổi ngày bắt đầu, dùng ngoại lệ nếu có", async () => {
    const id = await newLeave("staffA", { start_date: SOON, end_date: SOON });
    expect(await update("staffA", id, { startDate: SOON, endDate: SOON })).toEqual({ success: true });
    const other = await newLeave("staffB");
    const soon = { startDate: SOON, endDate: SOON };
    expect((await update("staffB", other, soon)).error).toContain("Ngày bắt đầu mới phải được báo trước ít nhất 3 ngày");
    const exception = await grantException("staffB", SOON);
    expect(await update("staffB", other, soon)).toEqual({ success: true });
    expect(await exceptionUse(exception)).toEqual({ used_at: expect.any(Date), used_request_id: other });
  });

  it("không sửa được đơn đã qua cấp 1; khoảng chỉ có ngày lễ bị từ chối", async () => {
    const id = await newLeave("staffA", { status: "APPROVED_BY_LEAD" });
    expect((await update("staffA", id)).error).toContain("Chỉ có thể sửa đơn đang chờ duyệt");
    await pool.query("INSERT INTO holidays (name, start_date, end_date, is_active) VALUES ('Lễ', $1, $1, TRUE)", [LEAVE_DATE]);
    expect(await update("staffA", id)).toEqual({ error: "Khoảng ngày không có ngày làm việc." });
  });
});

describe("cập nhật đơn đã hoàn tất", () => {
  /** Đơn đã ký + duyệt xong, rồi chủ đơn gửi bản cập nhật. */
  async function revised() {
    const id = await createOk("staffA");
    expect(await approve("managerA", id)).toEqual({ success: true });
    const approved = { ...(await snapshot("leave_requests", id)).row, signatures: await signatures(id) };
    expect(approved.status).toBe("COMPLETED");
    expect(await update("staffA", id)).toEqual({ error: "Bạn chưa thay đổi nội dung nào của đơn." });
    expect(await update("staffA", id, { endDate: THURSDAY })).toEqual({ success: true });
    return { id, approved };
  }
  async function expectRestored(id: string, approved: Record<string, unknown>) {
    const { updated_at: _before, signatures: oldSignatures, ...expected } = approved;
    const { updated_at: _after, ...row } = (await snapshot("leave_requests", id)).row;
    expect(row).toEqual(expected);
    expect(await signatures(id)).toEqual(oldSignatures);
  }

  it("đưa về chờ duyệt, lưu bản cũ, gỡ dấu duyệt; duyệt lại thì bỏ bản cũ", async () => {
    const { id, approved } = await revised();
    const { row } = await snapshot("leave_requests", id);
    expect(row).toMatchObject({ status: "PENDING", approver_id: null, end_date: THURSDAY });
    expect(row.approved_snapshot).toMatchObject({
      status: "COMPLETED", approver_id: ids.managerA, start_date: LEAVE_DATE, end_date: LEAVE_DATE,
      duration_days: 1, day_part: "FULL_DAY", requires_director_approval: false, reason: approved.reason,
    });
    expect(row.approved_snapshot.signatures).toHaveLength(2);
    expect((await signatures(id)).map((s) => s.signer_role)).toEqual(["APPLICANT"]);
    expect((await changes(id)).at(-1)).toMatchObject({ action: "REVISED", before_data: { status: "COMPLETED" } });

    expect(await approve("managerA", id)).toEqual({ success: true });
    expect((await snapshot("leave_requests", id)).row).toMatchObject({ status: "APPROVED_BY_LEAD", approved_snapshot: expect.any(Object) });
    expect(await approve("director", id)).toEqual({ success: true });
    expect((await snapshot("leave_requests", id)).row).toMatchObject({ status: "COMPLETED", approved_snapshot: null, end_date: THURSDAY });
  });

  it("từ chối bản cập nhật: khôi phục đúng bản đã duyệt", async () => {
    const { id, approved } = await revised();
    expect(await reject("managerA", id)).toEqual({ success: true });
    await expectRestored(id, approved);
    const last = (await changes(id)).at(-1);
    expect(last).toMatchObject({ action: "REVISION_REJECTED", before_data: { end_date: THURSDAY }, after_data: { end_date: LEAVE_DATE } });
    expect(last.after_data).not.toHaveProperty("signatures");
    expect((await approvals(id)).at(-1)).toEqual({ approver_id: ids.managerA, action: "REJECTED", comment: "Trùng lịch dự án" });
  });

  it("chủ đơn huỷ bản cập nhật: khôi phục, không xoá đơn", async () => {
    const { id, approved } = await revised();
    expect(await cancel("staffA", id)).toEqual({ success: true, revisionCancelled: true });
    await expectRestored(id, approved);
    const last = (await changes(id)).at(-1);
    expect(last).toMatchObject({ action: "REVISION_CANCELLED", before_data: { status: "PENDING", end_date: THURSDAY } });
    for (const key of ["id", "employee_id", "approved_snapshot"]) expect(last.before_data).not.toHaveProperty(key);
  });
});

describe("duyệt, từ chối, huỷ", () => {
  it("duyệt ghi người duyệt, dấu duyệt và ghi chú", async () => {
    const id = await createOk("staffA");
    expect(await approve("director", id)).toEqual({ success: true });
    expect((await snapshot("leave_requests", id)).row).toMatchObject({ status: "COMPLETED", approver_id: ids.director });
    expect(await approvals(id)).toEqual([{ approver_id: ids.director, action: "APPROVED_DIRECTOR", comment: "Đồng ý" }]);
    expect((await signatures(id)).map((s) => s.signer_role)).toEqual(["APPLICANT", "DIRECTOR"]);
  });

  it("từ chối đơn mới: ghi trạng thái và lý do", async () => {
    const id = await createOk("staffA");
    expect(await reject("managerA", id)).toEqual({ success: true });
    expect((await snapshot("leave_requests", id)).row).toMatchObject({
      status: "REJECTED", approver_id: ids.managerA, rejection_reason: "Trùng lịch dự án",
    });
    expect((await changes(id)).map((c) => c.action)).toEqual(["CREATED"]);
  });

  it("huỷ đơn đang chờ: xoá đơn cùng dữ liệu liên quan; đơn đã duyệt thì không", async () => {
    const id = await createOk("staffA");
    expect(await cancel("staffA", id)).toEqual({ success: true, revisionCancelled: false });
    expect(await statusOf("leave_requests", id)).toBeUndefined();
    expect([await changes(id), await approvals(id), await signatures(id)]).toEqual([[], [], []]);
    const done = await newLeave("staffA", { status: "COMPLETED" });
    expect((await cancel("staffA", done)).error).toContain("Chỉ có thể hủy đơn đang chờ duyệt");
    expect(await statusOf("leave_requests", done)).toBe("COMPLETED");
  });

  it("Kế toán huỷ đơn đã hoàn tất: chuyển CANCELLED", async () => {
    const id = await newLeave("staffA", { status: "WAITING_FOR_DOC" });
    actAs("accountant");
    expect(await leave.cancelCompletedLeaveRequestAction(null, form({ requestId: id, cancelReason: "Nhập nhầm ngày" })))
      .toEqual({ success: true });
    expect(await statusOf("leave_requests", id)).toBe("CANCELLED");
  });
});

describe("nộp giấy", () => {
  const png = () => new File([PNG_BYTES], "giấy/phép.png", { type: "image/png" });

  it("lưu tệp, hoàn tất đơn, chỉ nộp được một lần", async () => {
    const id = await newLeave("staffA", { status: "WAITING_FOR_DOC" });
    await expect(upload("staffA", id, png())).rejects.toThrow(`REDIRECT /leave/${id}`);
    const saved = await pool.query(
      "SELECT status, document_data, document_mime_type, document_file_name, document_url FROM leave_requests WHERE id = $1", [id],
    );
    expect(saved.rows[0]).toEqual({
      status: "COMPLETED", document_data: PNG_BYTES, document_mime_type: "image/png",
      document_file_name: "giấy_phép.png", document_url: `/api/leave/${id}/document`,
    });
    expect(await changes(id)).toMatchObject([{
      action: "LEAVE_DOCUMENT_UPLOADED", before_data: { status: "WAITING_FOR_DOC" },
      after_data: { status: "COMPLETED", document_file_name: "giấy_phép.png", document_uploaded_at: expect.any(String) },
    }]);
    expect((await upload("staffA", id, png())).error).toContain("Chỉ có thể nộp giấy một lần");
  });

  it("từ chối tệp sai loại, sai nội dung, rỗng; đơn không đổi", async () => {
    const id = await newLeave("staffA", { status: "WAITING_FOR_DOC" });
    const before = await snapshot("leave_requests", id);
    const file = (body: BlobPart[], type: string) => new File(body, "a", { type });
    expect((await upload("staffA", id, file(["x"], "text/plain"))).error).toBe("Chỉ chấp nhận tệp PDF, PNG hoặc JPEG.");
    expect((await upload("staffA", id, file(["x"], "application/pdf"))).error).toContain("không khớp với định dạng");
    expect((await upload("staffA", id, file([], "application/pdf"))).error).toContain("Tệp PDF phải có dung lượng");
    expect((await upload("staffA", id, file([], "image/png"))).error).toContain("Ảnh phải có dung lượng");
    expect(await snapshot("leave_requests", id)).toEqual(before);
  });
});

describe("mở ngoại lệ báo trước", () => {
  function grant(actor: UserKey, leaveStartDate: string, employee: UserKey = "staffA") {
    actAs(actor);
    return leave.grantLeaveNoticeExceptionAction(null, form({ employeeId: ids[employee], leaveStartDate, reason: "" }));
  }

  it("Giám đốc mở được một lần cho mỗi ngày; các trường hợp khác bị từ chối", async () => {
    expect((await grant("managerA", SOON)).error).toContain("Chỉ Giám đốc");
    expect((await grant("director", LEAVE_DATE)).error).toContain("đã đủ thời hạn báo trước");
    expect((await grant("director", addDays(SOON, -90))).error).toContain("trong vòng 60 ngày");
    expect((await grant("director", SOON, "admin")).error).toContain("Không tìm thấy nhân viên");
    expect((await grant("director", SOON)).success).toContain("Đã mở quyền");
    expect((await grant("director", SOON)).error).toContain("Đã có ngoại lệ đang mở");
    await createOk("staffA", { startDate: SOON, endDate: SOON });
  });
});
