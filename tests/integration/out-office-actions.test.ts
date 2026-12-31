/**
 * Hành vi của các server action ra ngoài / đi muộn / về sớm trên DB thật: tạo, sửa, duyệt/từ chối,
 * xác nhận ra/về, huỷ, đổi đơn. Phần "bị từ chối quyền" ở actions-denied.test.ts.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { revalidatePath } from "next/cache";
import { addDays } from "@/lib/date-time";
import { pool } from "@/lib/db/pool";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import * as outOffice from "@/lib/out-office/actions";
import { NO_WORKING_HOURS_ERROR } from "@/lib/out-office/request-rules";
import { readPhotoTakenAt } from "@/lib/out-office/return-photo";
import { readWatermarkTakenAt } from "@/lib/out-office/watermark-time";
import { phonePhoto } from "../support/phone-photo";
import {
  LEAVE_DATE, PNG_BYTES, actAs, createWorld, form, ids, newOutOffice, snapshot, statusOf, type UserKey,
} from "./support/world";

// Giờ in trên ảnh do Gemini đọc: thay bằng giá trị cho trước để không gọi mạng.
vi.mock("@/lib/out-office/watermark-time", () => ({ readWatermarkTakenAt: vi.fn() }));

const TABLE = "out_office_requests";
const SIGNATURE = `data:image/png;base64,${Buffer.concat([PNG_BYTES, Buffer.alloc(110, 7)]).toString("base64")}`;
const OVER_LIMIT =
  "Đơn việc riêng, đi muộn hoặc về sớm không được vượt quá 4 giờ làm việc. Giờ nghỉ trưa và ngoài ca không tính.";
const EARLY_LOCKED =
  "Chỉ đổi/hủy được đơn về sớm đã duyệt của chính bạn, khi Bảo vệ chưa xác nhận rời công ty.";
const CANCEL_REASON = "Đổi kế hoạch";

const base = {
  requestDate: LEAVE_DATE, requestKind: "OUTING", startTime: "09:00", endTime: "10:30",
  reasonType: "WORK", reason: "Gặp khách hàng",
};
const lateArrival = { requestKind: "LATE_ARRIVAL", startTime: "07:30", endTime: "09:00" };
const earlyDeparture = { requestKind: "EARLY_DEPARTURE", startTime: "16:00", endTime: "18:00" };
type Fields = Record<string, string | Blob>;
type Action = (prev: null, data: FormData) => Promise<{ success?: boolean; error?: string }>;

function run(actor: UserKey, action: Action, requestId: string, fields: Fields = {}) {
  actAs(actor);
  return action(null, form({ requestId, ...fields }));
}
function create(actor: UserKey, fields: Fields = {}) {
  actAs(actor);
  return outOffice.createOutOfficeRequestAction(null, form({ ...base, signatureData: SIGNATURE, ...fields }));
}
async function createOk(actor: UserKey, fields: Fields = {}): Promise<string> {
  await expect(create(actor, fields)).rejects.toThrow("REDIRECT /out-office");
  const result = await pool.query<{ id: string }>(
    `SELECT id FROM ${TABLE} WHERE employee_id = $1 ORDER BY created_at DESC LIMIT 1`, [ids[actor]],
  );
  return result.rows[0].id;
}
function update(actor: UserKey, requestId: string, fields: Fields = {}) {
  const { requestKind: _kind, ...editable } = base;
  return run(actor, outOffice.updatePendingOutOfficeRequestAction, requestId, { ...editable, ...fields });
}

async function row(requestId: string) {
  return (await snapshot(TABLE, requestId)).row;
}
async function countRequests(actor: UserKey) {
  return (await pool.query(`SELECT 1 FROM ${TABLE} WHERE employee_id = $1`, [ids[actor]])).rowCount;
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
    "SELECT signer_role, signer_id, signature_data FROM request_signatures WHERE request_id = $1 ORDER BY signer_role",
    [requestId],
  );
  return result.rows;
}
/** Người nhận thông báo của đơn, theo tên trong dữ liệu mẫu. */
async function notified(requestId: string): Promise<string[]> {
  const result = await pool.query<{ login_username: string }>(
    `SELECT DISTINCT u.login_username FROM notifications n JOIN users u ON u.id = n.user_id
      WHERE n.url LIKE '%' || $1 || '%' ORDER BY 1`, [requestId],
  );
  return result.rows.map((item) => item.login_username);
}
const refreshed = () => vi.mocked(revalidatePath).mock.calls.map(([path]) => path);

/** Đơn đã duyệt, Bảo vệ đã xác nhận ra cách đây `minutesAgo` phút. */
function newDeparted(owner: UserKey, minutesAgo = 60, extra: Record<string, unknown> = {}) {
  return newOutOffice(owner, {
    status: "APPROVED", request_date: getVietnamDateOnly(),
    actual_departure_at: new Date(Date.now() - minutesAgo * 60_000), ...extra,
  });
}
function newEarlyDeparture(owner: UserKey, extra: Record<string, unknown> = {}) {
  return newOutOffice(owner, {
    request_kind: "EARLY_DEPARTURE", reason_type: "NOT_APPLICABLE", start_time: "15:00", end_time: "18:00",
    estimated_hours: 3, status: "APPROVED", ...extra,
  });
}

beforeAll(createWorld);
afterAll(() => pool.end());
beforeEach(async () => {
  vi.mocked(revalidatePath).mockClear();
  vi.mocked(readWatermarkTakenAt).mockReset().mockResolvedValue(null);
  await pool.query(
    `TRUNCATE ${TABLE}, approval_history, request_change_history, request_signatures, notifications CASCADE`,
  );
  await pool.query("UPDATE users SET signature_data = NULL");
});

describe("tạo đơn", () => {
  it("ra ngoài: ghi đơn, lịch sử, chữ ký, thông báo rồi chuyển về /out-office", async () => {
    const id = await createOk("staffA", { reason: "  Gặp khách hàng  " });
    const saved = {
      request_date: LEAVE_DATE, start_time: "09:00", end_time: "10:30", estimated_hours: 1.5,
      request_kind: "OUTING", reason_type: "WORK", reason: "Gặp khách hàng", status: "PENDING",
    };
    expect(await row(id)).toMatchObject({
      ...saved, start_time: "09:00:00", end_time: "10:30:00", employee_id: ids.staffA, approver_id: null,
    });
    expect(await changes(id)).toEqual([
      { action: "CREATED", actor_id: ids.staffA, before_data: null, after_data: saved },
    ]);
    expect(await signatures(id)).toEqual([
      { signer_role: "APPLICANT", signer_id: ids.staffA, signature_data: SIGNATURE },
    ]);
    expect(await notified(id)).toEqual(expect.arrayContaining(["leadA", "managerA"]));
    expect(refreshed()).toEqual(["/out-office"]);
  });

  it("đi muộn → RECORDED, về sớm → PENDING; bỏ qua mục đích gửi lên", async () => {
    const late = await createOk("staffA", lateArrival);
    expect(await row(late)).toMatchObject({ status: "RECORDED", reason_type: "NOT_APPLICABLE", estimated_hours: 1.5 });
    const early = await createOk("staffA", earlyDeparture);
    expect(await row(early)).toMatchObject({ status: "PENDING", reason_type: "NOT_APPLICABLE", estimated_hours: 2 });
  });

  it("chưa được gán người duyệt: chỉ tạo được đơn đi muộn", async () => {
    await pool.query("UPDATE users SET manager_id = NULL WHERE id = $1", [ids.staffB]);
    try {
      expect((await create("staffB")).error).toContain("chưa được gán người duyệt");
      await createOk("staffB", lateArrival);
    } finally {
      await pool.query("UPDATE users SET manager_id = $2 WHERE id = $1", [ids.staffB, ids.managerB]);
    }
  });

  it.each<[string, Fields, string]>([
    ["ngày sai", { requestDate: "2026-02-30" }, "Ngày không hợp lệ (dd/mm/yyyy)"],
    ["giờ sai dạng", { startTime: "9h" }, "Giờ bắt đầu không hợp lệ (HH:MM)"],
    ["lý do ngắn", { reason: "abc" }, "Lý do xin ra ngoài phải có ít nhất 5 ký tự"],
    ["ngoài giờ làm (00:09 thay vì 12:09)", { startTime: "00:09", endTime: "01:09" }, NO_WORKING_HOURS_ERROR],
    ["giờ ngược", { startTime: "11:00" }, "Khoảng thời gian không hợp lệ."],
    ["giờ không có thật", { endTime: "25:00" }, "Khoảng thời gian không hợp lệ."],
    ["đi muộn sai giờ bắt đầu", { ...lateArrival, startTime: "08:00" }, "Khung giờ cố định không hợp lệ; vui lòng tải lại biểu mẫu."],
    ["về sớm sai giờ kết thúc", { ...earlyDeparture, endTime: "17:00" }, "Khung giờ cố định không hợp lệ; vui lòng tải lại biểu mẫu."],
    ["việc riêng quá 4 giờ", { reasonType: "PERSONAL", startTime: "07:30", endTime: "15:00" }, OVER_LIMIT],
    ["về sớm quá 4 giờ", { ...earlyDeparture, startTime: "10:00" }, OVER_LIMIT],
    ["không có chữ ký", { signatureData: "" }, "Bạn chưa ký. Vui lòng ký vào ô chữ ký trước khi gửi."],
  ])("từ chối: %s", async (_name, fields, message) => {
    expect(await create("staffA", fields)).toEqual({ error: message });
    expect(await countRequests("staffA")).toBe(0);
  });

  it("ra ngoài phải chọn mục đích; việc công được quá 4 giờ", async () => {
    actAs("staffA");
    const { reasonType: _reasonType, ...noReasonType } = base;
    expect(await outOffice.createOutOfficeRequestAction(null, form({ ...noReasonType, signatureData: SIGNATURE })))
      .toEqual({ error: "Vui lòng chọn mục đích ra ngoài." });
    const id = await createOk("staffA", { startTime: "07:30", endTime: "18:00" });
    expect((await row(id)).estimated_hours).toBe(8.92);
  });

  it("chặn trùng giờ, bỏ qua đơn từ chối/huỷ, cho phép nối tiếp", async () => {
    await newOutOffice("staffA", { status: "REJECTED" });
    await newOutOffice("staffA", { status: "CANCELLED" });
    await createOk("staffA");
    expect(await create("staffA", { startTime: "10:00", endTime: "11:00" })).toEqual({
      error: "Bạn đã có một đơn ra ngoài khác trong cùng khoảng thời gian này.",
    });
    await createOk("staffA", { startTime: "10:30", endTime: "11:00" });
  });

  it("hai lần gửi cùng lúc chỉ tạo một đơn", async () => {
    const results = await Promise.allSettled([create("staffA"), create("staffA")]);
    expect(results.map((r) => r.status).sort()).toEqual(["fulfilled", "rejected"]);
    expect(await countRequests("staffA")).toBe(1);
  });

  it("DB thiếu migration 007 → báo đúng việc cần làm, không ghi gì", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const name = "out_office_requests_reason_type_check";
    const old = await pool.query<{ def: string }>(
      "SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = $1", [name],
    );
    await pool.query(`ALTER TABLE ${TABLE} DROP CONSTRAINT ${name}`);
    await pool.query(`ALTER TABLE ${TABLE} ADD CONSTRAINT ${name} CHECK (reason_type IN ('WORK', 'PERSONAL'))`);
    try {
      expect((await create("staffA", lateArrival)).error).toContain("007_out_office_security_departure_and_request_kinds.sql");
      expect(log).toHaveBeenCalledWith("[Create Gate Pass Error]", expect.anything());
      expect(await countRequests("staffA")).toBe(0);
    } finally {
      await pool.query(`ALTER TABLE ${TABLE} DROP CONSTRAINT ${name}`);
      await pool.query(`ALTER TABLE ${TABLE} ADD CONSTRAINT ${name} ${old.rows[0].def}`);
      log.mockRestore();
    }
  });
});

describe("sửa đơn đang chờ", () => {
  it("ghi nội dung mới, lưu lịch sử trước/sau, ký lại", async () => {
    const id = await createOk("staffA");
    const newSignature = SIGNATURE.replace(/BwcH/, "CAgI");
    await pool.query("UPDATE users SET signature_data = $2 WHERE id = $1", [ids.staffA, newSignature]);
    vi.mocked(revalidatePath).mockClear();
    expect(await update("staffA", id, { startTime: "13:15", endTime: "14:15", reasonType: "PERSONAL", reason: "Lý do mới" }))
      .toEqual({ success: true });
    const saved = {
      request_date: LEAVE_DATE, start_time: "13:15", end_time: "14:15", estimated_hours: 1,
      reason_type: "PERSONAL", reason: "Lý do mới",
    };
    expect(await row(id)).toMatchObject({ ...saved, start_time: "13:15:00", end_time: "14:15:00", status: "PENDING" });
    expect((await changes(id))[1]).toEqual({
      action: "UPDATED", actor_id: ids.staffA, after_data: saved,
      before_data: {
        id, employee_id: ids.staffA, status: "PENDING", request_kind: "OUTING", request_date: LEAVE_DATE,
        start_time: "09:00", end_time: "10:30", estimated_hours: 1.5, reason_type: "WORK", reason: base.reason,
      },
    });
    expect((await signatures(id))[0].signature_data).toBe(newSignature);
    expect(refreshed()).toEqual(["/out-office", `/out-office/${id}`, "/approvals/out-office", "/"]);
  });

  it("chặn trùng đơn khác nhưng bỏ qua chính đơn đang sửa", async () => {
    const id = await newOutOffice("staffA");
    await newOutOffice("staffA", { start_time: "14:00", end_time: "15:00" });
    expect(await update("staffA", id, { endTime: "14:30" })).toEqual({
      error: "Khung giờ mới bị trùng với một đơn ra ngoài khác.",
    });
    expect(await update("staffA", id, { endTime: "14:00" })).toEqual({ success: true });
  });

  it("kiểm tra theo loại đơn đang lưu", async () => {
    const outing = await newOutOffice("staffA");
    expect(await update("staffA", outing, { startTime: "01:00", endTime: "02:00" })).toEqual({ error: NO_WORKING_HOURS_ERROR });
    expect(await update("staffA", outing, { startTime: "11:00" })).toEqual({ error: "Khoảng giờ không hợp lệ." });
    expect(await update("staffA", outing, { reasonType: "PERSONAL", startTime: "07:30", endTime: "15:00" }))
      .toEqual({ error: OVER_LIMIT });
    const { requestKind: _kind, reasonType: _type, ...rest } = base;
    expect(await run("staffA", outOffice.updatePendingOutOfficeRequestAction, outing, rest))
      .toEqual({ error: "Vui lòng chọn mục đích ra ngoài." });
    const early = await newEarlyDeparture("staffA", { status: "PENDING" });
    expect(await update("staffA", early, { startTime: "15:00", endTime: "17:00" }))
      .toEqual({ error: "Giờ kết thúc làm của đơn về sớm phải là 18:00." });
    expect(await update("staffA", early, { startTime: "10:00", endTime: "18:00" })).toEqual({ error: OVER_LIMIT });
    expect(await update("staffA", early, { startTime: "16:00", endTime: "18:00" })).toEqual({ success: true });
    expect((await row(early)).reason_type).toBe("NOT_APPLICABLE");
    // Sửa đơn đi muộn KHÔNG bắt buộc bắt đầu 07:30 (khác lúc tạo).
    const late = await newOutOffice("staffB", { request_kind: "LATE_ARRIVAL", reason_type: "NOT_APPLICABLE" });
    expect(await update("staffB", late)).toEqual({ success: true });
  });

  it("đơn đã duyệt hoặc không tồn tại thì không sửa được", async () => {
    const id = await newOutOffice("staffA", { status: "APPROVED" });
    const error = { error: "Chỉ có thể sửa đơn đang chờ duyệt của chính bạn." };
    expect(await update("staffA", id)).toEqual(error);
    expect(await update("staffA", ids.staffA)).toEqual(error);
    expect(await update("staffA", "abc")).toEqual({ error: "Mã đơn không hợp lệ." });
  });
});

describe("duyệt, từ chối", () => {
  it.each([
    ["leadA", "APPROVED_LEAD", "LEAD"],
    ["director", "APPROVED_DIRECTOR", "DIRECTOR"],
    ["admin", "APPROVED_ADMIN", "ADMIN"],
  ] as const)("%s duyệt: ghi người duyệt, dấu duyệt, ghi chú", async (actor, action, signerRole) => {
    const id = await createOk("staffA");
    vi.mocked(revalidatePath).mockClear();
    expect(await run(actor, outOffice.approveOutOfficeRequestAction, id, { comment: " Đồng ý " })).toEqual({ success: true });
    expect(await row(id)).toMatchObject({ status: "APPROVED", approver_id: ids[actor] });
    expect(await approvals(id)).toEqual([{ approver_id: ids[actor], action, comment: "Đồng ý" }]);
    expect(await signatures(id)).toContainEqual({ signer_role: signerRole, signer_id: ids[actor], signature_data: "" });
    expect(await notified(id)).toEqual(expect.arrayContaining(["security", "staffA"]));
    expect(refreshed()).toEqual(["/approvals/out-office", `/out-office/${id}`]);
  });

  it("từ chối: ghi trạng thái, lý do", async () => {
    const id = await newOutOffice("staffA");
    expect(await run("leadA", outOffice.rejectOutOfficeRequestAction, id, { rejectionReason: "abc" }))
      .toEqual({ error: "Lý do từ chối cần ít nhất 5 ký tự." });
    expect(await run("leadA", outOffice.rejectOutOfficeRequestAction, id, { rejectionReason: "Trùng lịch họp" }))
      .toEqual({ success: true });
    expect(await row(id)).toMatchObject({ status: "REJECTED", approver_id: ids.leadA, rejection_reason: "Trùng lịch họp" });
    expect(await approvals(id)).toEqual([{ approver_id: ids.leadA, action: "REJECTED", comment: "Trùng lịch họp" }]);
    expect(await notified(id)).toEqual(["staffA"]);
  });

  it("đơn không tồn tại", async () => {
    const error = { error: "Không tìm thấy đơn xin ra ngoài." };
    expect(await run("admin", outOffice.approveOutOfficeRequestAction, ids.staffA)).toEqual(error);
    expect(await run("admin", outOffice.rejectOutOfficeRequestAction, ids.staffA, { rejectionReason: "Trùng lịch họp" })).toEqual(error);
  });
});

describe("Bảo vệ xác nhận ra", () => {
  const confirm = (id: string) => run("security", outOffice.confirmOutOfficeDepartureAction, id);

  it("ra ngoài giữ APPROVED, về sớm hoàn tất luôn; chỉ xác nhận một lần", async () => {
    const outing = await newOutOffice("staffA", { status: "APPROVED", request_date: getVietnamDateOnly() });
    expect(await confirm(outing)).toEqual({ success: true });
    expect(await row(outing)).toMatchObject({
      status: "APPROVED", departure_confirmed_by: ids.security, actual_departure_at: expect.any(String),
    });
    expect(await approvals(outing)).toEqual([{ approver_id: ids.security, action: "DEPARTURE_CONFIRMED", comment: null }]);
    expect(refreshed()).toEqual(["/approvals/out-office/departures", `/out-office/${outing}`, "/"]);
    expect(await notified(outing)).toContain("accountant");
    expect(await confirm(outing)).toEqual({ error: "Đơn chưa được duyệt hoặc thời điểm ra đã được xác nhận." });

    const early = await newEarlyDeparture("staffA", { request_date: getVietnamDateOnly() });
    expect(await confirm(early)).toEqual({ success: true });
    expect(await statusOf(TABLE, early)).toBe("COMPLETED");
    expect(await notified(early)).toEqual(["staffA"]);
  });

  it("chặn sai quyền, chưa duyệt, chưa đến ngày, không tồn tại", async () => {
    const future = await newOutOffice("staffA", { status: "APPROVED" });
    expect((await run("accountant", outOffice.confirmOutOfficeDepartureAction, future)).error).toContain("Chỉ Bảo vệ");
    expect((await confirm(future)).error).toContain("Chưa đến ngày ra ngoài");
    expect((await confirm(await newOutOffice("staffA"))).error).toContain("Đơn chưa được duyệt");
    expect(await confirm(ids.staffA)).toEqual({ error: "Không tìm thấy đơn." });
    expect(await confirm("abc")).toEqual({ error: "Mã đơn không hợp lệ." });
  });
});

describe("Kế toán xác nhận về", () => {
  const confirm = (actor: UserKey, id: string, fields: Fields = {}) =>
    run(actor, outOffice.confirmOutOfficeReturnAction, id, fields);
  /** Giờ Việt Nam dạng ô nhập datetime-local. */
  const localInput = (minutesAgo: number) =>
    new Date(Date.now() - minutesAgo * 60_000 + 7 * 3_600_000).toISOString().slice(0, 16);

  it("bỏ trống giờ → lấy lúc bấm, hoàn tất đơn", async () => {
    const id = await newDeparted("staffA");
    expect(await confirm("accountant", id, { comment: "Đã về" })).toEqual({ success: true });
    const saved = await row(id);
    expect(saved).toMatchObject({ status: "COMPLETED", return_method: "ACCOUNTANT" });
    expect(Math.abs(Date.now() - Date.parse(saved.actual_return_at))).toBeLessThan(10_000);
    expect(await approvals(id)).toEqual([{ approver_id: ids.accountant, action: "RETURN_CONFIRMED", comment: "Đã về" }]);
    expect(refreshed()).toEqual([
      "/out-office", `/out-office/${id}`, "/approvals/out-office/returns", "/approvals/out-office", "/",
    ]);
    expect(await notified(id)).toEqual(["staffA"]);
    expect(await confirm("accountant", id)).toEqual({ error: "Đơn này không còn chờ xác nhận đã quay lại." });
  });

  it("nhập giờ lệch >5 phút: bắt buộc lý do, lưu đúng giờ VN; lệch ít thì coi như lúc bấm", async () => {
    const id = await newDeparted("staffA");
    const returnAt = localInput(30);
    expect(await confirm("accountant", id, { returnAt }))
      .toEqual({ error: "Vui lòng ghi lý do khi chỉnh giờ về khác thời điểm xác nhận." });
    expect(await confirm("accountant", id, { returnAt, comment: "Quên bấm" })).toEqual({ success: true });
    expect(Date.parse((await row(id)).actual_return_at)).toBe(Date.parse(`${returnAt}:00+07:00`));
    expect((await approvals(id))[0].comment).toBe(`Giờ về được ghi nhận lúc ${returnAt.replace("T", " ")}. Lý do: Quên bấm`);

    const near = await newDeparted("staffA");
    expect(await confirm("accountant", near, { returnAt: localInput(3) })).toEqual({ success: true });
    expect(Math.abs(Date.now() - Date.parse((await row(near)).actual_return_at))).toBeLessThan(10_000);
    expect((await approvals(near))[0].comment).toBeNull();
  });

  it("từ chối giờ sai, giờ tương lai, giờ trước lúc ra", async () => {
    const id = await newDeparted("staffA");
    expect(await confirm("accountant", id, { returnAt: "10:00" })).toEqual({ error: "Giờ về không hợp lệ." });
    expect(await confirm("accountant", id, { returnAt: "2026-13-45T10:00" })).toEqual({ error: "Giờ về không hợp lệ." });
    expect(await confirm("accountant", id, { returnAt: localInput(-10) }))
      .toEqual({ error: "Giờ về không được muộn hơn thời điểm hiện tại." });
    expect(await confirm("accountant", id, { returnAt: localInput(120), comment: "Quên bấm" }))
      .toEqual({ error: "Giờ về không được sớm hơn giờ Bảo vệ xác nhận ra." });
    expect(await statusOf(TABLE, id)).toBe("APPROVED");
  });

  it("từ chối sai loại đơn, chưa ra, sai quyền, không tồn tại", async () => {
    expect((await confirm("accountant", await newDeparted("staffA", 60, { request_kind: "EARLY_DEPARTURE" }))).error)
      .toContain("Chỉ đơn ra ngoài");
    expect((await confirm("accountant", await newOutOffice("staffA", { status: "APPROVED" }))).error)
      .toContain("Bảo vệ cần xác nhận");
    expect(await confirm("managerA", await newDeparted("staffA", 60, { approver_id: ids.managerA })))
      .toEqual({ error: "Bạn không có quyền xác nhận đơn ra ngoài này." });
    expect(await confirm("accountant", ids.staffA)).toEqual({ error: "Không tìm thấy đơn xin ra ngoài." });
  });

  it("đơn của Kế toán: người đã duyệt chỉ xác nhận được khi công ty có đúng 1 Kế toán", async () => {
    const id = await newDeparted("accountant", 60, { approver_id: ids.director });
    expect((await confirm("director", id)).error).toContain("không có quyền xác nhận");
    await pool.query("UPDATE users SET is_active = FALSE WHERE id = $1", [ids.accountantLeadB]);
    try {
      expect(await confirm("director", id)).toEqual({ success: true });
    } finally {
      await pool.query("UPDATE users SET is_active = TRUE WHERE id = $1", [ids.accountantLeadB]);
    }
  });
});

describe("nhân viên xác nhận về bằng ảnh", () => {
  const png = (body: BlobPart[] = [new Uint8Array(PNG_BYTES)]) => new File(body, "anh.png", { type: "image/png" });
  const upload = (id: string, photo: string | Blob = png()) =>
    run("staffA", outOffice.confirmReturnByPhotoAction, id, { photo });
  const photoRow = async (id: string) =>
    (await pool.query(
      `SELECT status, return_method, return_photo_data, return_photo_type, return_photo_taken_at,
              return_photo_time_source FROM ${TABLE} WHERE id = $1`, [id],
    )).rows[0];

  it("không đọc được giờ chụp: vẫn hoàn tất, lưu cảnh báo", async () => {
    const id = await newDeparted("staffA");
    expect(await upload(id)).toEqual({ success: true });
    expect(await photoRow(id)).toEqual({
      status: "COMPLETED", return_method: "PHOTO", return_photo_data: PNG_BYTES, return_photo_type: "image/png",
      return_photo_taken_at: null, return_photo_time_source: null,
    });
    expect(await approvals(id)).toEqual([{
      approver_id: ids.staffA, action: "RETURN_PHOTO", comment: expect.stringContaining("Không đọc được giờ chụp"),
    }]);
    expect(await notified(id)).toContain("accountant");
    expect(refreshed()).toEqual([
      "/out-office", `/out-office/${id}`, "/approvals/out-office/returns", "/approvals/out-office", "/",
    ]);
  });

  it.each<[string, number, string | null]>([
    ["hợp lệ", 2, null],
    ["trước giờ ra", 90, "Giờ chụp ảnh sớm hơn giờ Bảo vệ xác nhận ra."],
    ["lệch quá 30 phút", 45, "Giờ chụp lệch 45 phút so với lúc tải ảnh lên."],
  ])("giờ in trên ảnh %s", async (_name, minutesAgo, warning) => {
    const takenAt = new Date(Date.now() - minutesAgo * 60_000);
    vi.mocked(readWatermarkTakenAt).mockResolvedValue(takenAt);
    const id = await newDeparted("staffA");
    expect(await upload(id)).toEqual({ success: true });
    expect(await photoRow(id)).toMatchObject({ return_photo_taken_at: takenAt, return_photo_time_source: "WATERMARK" });
    expect((await approvals(id))[0].comment).toBe(warning);
  });

  it("ảnh lớn được thu nhỏ khi lưu, giờ chụp lấy từ ảnh gốc và vẫn còn trong ảnh đã lưu", async () => {
    const takenAt = new Date(Math.floor(Date.now() / 1000) * 1000 - 2 * 60_000);
    const original = await phonePhoto(takenAt).toBuffer();
    const id = await newDeparted("staffA");
    expect(await upload(id, new File([new Uint8Array(original)], "anh.jpg"))).toEqual({ success: true });

    const { return_photo_data: stored, ...saved } = await photoRow(id);
    expect(saved).toMatchObject({
      status: "COMPLETED", return_photo_type: "image/jpeg", return_photo_taken_at: takenAt, return_photo_time_source: "EXIF",
    });
    expect(stored.length).toBeLessThan(original.length / 2);
    expect(await readPhotoTakenAt(stored)).toEqual(takenAt);
    expect(readWatermarkTakenAt).not.toHaveBeenCalled();
  });

  it("đọc giờ trên ảnh bị lỗi thì coi như không đọc được", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    vi.mocked(readWatermarkTakenAt).mockRejectedValue(new Error("quá tải"));
    expect(await upload(await newDeparted("staffA"))).toEqual({ success: true });
    expect(log).toHaveBeenCalledWith("[Return Photo Watermark Error]", expect.anything());
    log.mockRestore();
  });

  it("từ chối tệp sai và đơn sai trạng thái, không gọi AI", async () => {
    const id = await newDeparted("staffA");
    expect(await upload(id, "abc")).toEqual({ error: "Vui lòng chọn ảnh Timemark." });
    expect(await upload(id, png([]))).toEqual({ error: "Ảnh phải có dung lượng từ 1 byte đến 5MB." });
    expect(await upload(id, png(["khong phai anh"]))).toEqual({ error: "Chỉ nhận ảnh JPEG hoặc PNG." });
    expect(await upload("abc")).toEqual({ error: "Mã đơn không hợp lệ." });
    const waiting = { error: "Đơn này không còn chờ xác nhận đã quay lại." };
    expect(await upload(await newOutOffice("staffA"))).toEqual(waiting);
    expect(await upload(ids.staffA)).toEqual(waiting);
    expect(readWatermarkTakenAt).not.toHaveBeenCalled();
    expect((await upload(await newOutOffice("staffA", { status: "APPROVED" }))).error).toContain("Bảo vệ cần xác nhận");
    expect(await statusOf(TABLE, id)).toBe("APPROVED");
  });

  it("đơn bị xử lý trong lúc đọc ảnh thì không ghi đè", async () => {
    const id = await newDeparted("staffA");
    vi.mocked(readWatermarkTakenAt).mockImplementation(async () => {
      await pool.query(`UPDATE ${TABLE} SET status = 'COMPLETED' WHERE id = $1`, [id]);
      return null;
    });
    expect(await upload(id)).toEqual({ error: "Đơn này không còn chờ xác nhận đã quay lại." });
    expect(await approvals(id)).toEqual([]);
  });
});

describe("huỷ đơn", () => {
  it("chủ đơn huỷ đơn chờ: xoá đơn cùng dữ liệu liên quan; đơn đã duyệt thì không", async () => {
    const id = await createOk("staffA");
    vi.mocked(revalidatePath).mockClear();
    expect(await run("staffA", outOffice.cancelPendingOutOfficeRequestAction, id)).toEqual({ success: true });
    expect(await statusOf(TABLE, id)).toBeUndefined();
    expect([await changes(id), await approvals(id), await signatures(id)]).toEqual([[], [], []]);
    expect(refreshed()).toEqual(["/out-office", `/out-office/${id}`, "/approvals/out-office", "/"]);
    const approved = await newOutOffice("staffA", { status: "APPROVED" });
    expect(await run("staffA", outOffice.cancelPendingOutOfficeRequestAction, approved))
      .toEqual({ error: "Chỉ có thể hủy đơn đang chờ duyệt của chính bạn." });
  });

  it("Kế toán huỷ đơn đã hoàn tất", async () => {
    const id = await newOutOffice("staffA", { status: "COMPLETED" });
    expect(await run("accountant", outOffice.cancelCompletedOutOfficeRequestAction, id, { cancelReason: CANCEL_REASON }))
      .toEqual({ success: true });
    expect(await statusOf(TABLE, id)).toBe("CANCELLED");
    expect(refreshed()).toEqual(["/out-office", `/out-office/${id}`, `/out-office/${id}/form`, "/"]);
    expect(await changes(id)).toEqual([{
      action: "CANCELLED", actor_id: ids.accountant, before_data: { status: "COMPLETED" },
      after_data: { status: "CANCELLED", cancel_reason: CANCEL_REASON },
    }]);
    expect(await run("accountant", outOffice.cancelCompletedOutOfficeRequestAction, ids.staffA, { cancelReason: CANCEL_REASON }))
      .toEqual({ error: "Không tìm thấy đơn." });
  });

  it("Trưởng nhóm huỷ đơn chưa hoàn tất của thành viên", async () => {
    const cancelByLead = (id: string) =>
      run("leadA", outOffice.cancelOutOfficeByTeamLeadAction, id, { cancelReason: CANCEL_REASON });
    for (const status of ["PENDING", "APPROVED", "RECORDED"]) {
      const id = await newOutOffice("staffA", { status });
      vi.mocked(revalidatePath).mockClear();
      expect(await cancelByLead(id)).toEqual({ success: true });
      expect(await statusOf(TABLE, id)).toBe("CANCELLED");
      expect(await changes(id)).toEqual([{
        action: "CANCELLED", actor_id: ids.leadA, before_data: { status },
        after_data: { status: "CANCELLED", cancel_reason: CANCEL_REASON },
      }]);
      expect((await notified(id)).includes("security")).toBe(status === "APPROVED");
      expect(refreshed()).toEqual([
        "/out-office", `/out-office/${id}`, "/approvals/out-office", "/approvals/out-office/departures", "/",
        `/out-office/${id}/form`,
      ]);
    }
    expect((await cancelByLead(await newOutOffice("staffA", { status: "COMPLETED" }))).error).toContain("khi đơn chưa hoàn tất");
    expect((await cancelByLead(ids.staffA)).error).toContain("Chỉ Trưởng nhóm phụ trách");
  });
});

describe("đơn về sớm đã duyệt", () => {
  const convert = (id: string, fields: Fields = {}) =>
    run("staffA", outOffice.convertEarlyDepartureToOutingAction, id, { endTime: "16:30", reasonType: "PERSONAL", ...fields });

  it("chủ đơn huỷ được khi Bảo vệ chưa xác nhận", async () => {
    const id = await newEarlyDeparture("staffA");
    const cancel = (requestId: string) =>
      run("staffA", outOffice.cancelApprovedEarlyDepartureAction, requestId, { cancelReason: CANCEL_REASON });
    expect(await cancel(id)).toEqual({ success: true });
    expect(await statusOf(TABLE, id)).toBe("CANCELLED");
    expect(await changes(id)).toEqual([{
      action: "CANCELLED", actor_id: ids.staffA, before_data: { status: "APPROVED" },
      after_data: { status: "CANCELLED", cancel_reason: CANCEL_REASON },
    }]);
    expect(refreshed()).toEqual([
      "/out-office", `/out-office/${id}`, "/approvals/out-office", "/approvals/out-office/departures", "/",
    ]);
    expect(await cancel(await newEarlyDeparture("staffA", { actual_departure_at: new Date() }))).toEqual({ error: EARLY_LOCKED });
  });

  it("đổi thành đơn ra ngoài: về chờ duyệt, bỏ dấu duyệt cũ, giữ chữ ký người nộp", async () => {
    const id = await createOk("staffA", { ...earlyDeparture, startTime: "15:00" });
    expect(await run("leadA", outOffice.approveOutOfficeRequestAction, id)).toEqual({ success: true });
    expect(await signatures(id)).toHaveLength(2);
    vi.mocked(revalidatePath).mockClear();
    expect(await convert(id)).toEqual({ success: true });
    expect(await row(id)).toMatchObject({
      request_kind: "OUTING", status: "PENDING", approver_id: null, start_time: "15:00:00", end_time: "16:30:00",
      estimated_hours: 1.5, reason_type: "PERSONAL", reason: base.reason,
    });
    expect((await signatures(id)).map((s) => s.signer_role)).toEqual(["APPLICANT"]);
    expect((await changes(id)).at(-1)).toEqual({
      action: "UPDATED", actor_id: ids.staffA,
      before_data: { request_kind: "EARLY_DEPARTURE", status: "APPROVED", end_time: "18:00", estimated_hours: 3 },
      after_data: {
        request_kind: "OUTING", status: "PENDING", end_time: "16:30", estimated_hours: 1.5, reason_type: "PERSONAL",
      },
    });
    expect(refreshed()).toEqual([
      "/out-office", `/out-office/${id}`, "/approvals/out-office", "/approvals/out-office/departures", "/",
      `/out-office/${id}/form`,
    ]);
  });

  it("từ chối giờ quay lại sai, việc riêng quá 4 giờ, đơn đã rời công ty", async () => {
    const id = await newEarlyDeparture("staffA");
    const outOfRange = { error: "Giờ quay lại phải sau 15:00 và trước 18:00." };
    expect(await convert(id, { endTime: "15:00" })).toEqual(outOfRange);
    expect(await convert(id, { endTime: "18:00" })).toEqual(outOfRange);
    expect(await convert(id, { endTime: "15:99" })).toEqual({ error: "Khoảng giờ không hợp lệ." });
    expect(await convert(id, { reasonType: "" })).toEqual({ error: "Vui lòng chọn mục đích ra ngoài." });
    const long = await newEarlyDeparture("staffA", { start_time: "08:00" });
    expect(await convert(long, { endTime: "15:00" }))
      .toEqual({ error: "Đơn ra ngoài việc riêng không được vượt quá 4 giờ làm việc." });
    expect(await convert(await newEarlyDeparture("staffA", { actual_departure_at: new Date() }))).toEqual({ error: EARLY_LOCKED });
    expect(await statusOf(TABLE, id)).toBe("APPROVED");
  });
});

describe("lỗi DB giữa chừng", () => {
  it("huỷ hết thay đổi, ghi log, trả thông báo chung", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const pending = await newOutOffice("staffA");
    const early = await newEarlyDeparture("staffA");
    const today = await newOutOffice("staffA", { status: "APPROVED", request_date: addDays(getVietnamDateOnly(), -1) });
    const departed = await newDeparted("staffA");
    const completed = await newOutOffice("staffA2", { status: "COMPLETED" });
    // Câu ghi lịch sử là câu cuối của mỗi transaction: chặn nó để thử rollback.
    for (const table of ["approval_history", "request_change_history"]) {
      await pool.query(`ALTER TABLE ${table} ADD CONSTRAINT test_block CHECK (false) NOT VALID`);
    }
    try {
      const photo = new File([new Uint8Array(PNG_BYTES)], "anh.png");
      const { requestKind: _kind, ...edit } = base;
      const cases: Array<[UserKey, Action, string, Fields, string, string]> = [
        ["leadA", outOffice.approveOutOfficeRequestAction, pending, {}, "[Approve Gate Pass Error]", "Có lỗi xảy ra khi phê duyệt đơn. Vui lòng thử lại sau."],
        ["leadA", outOffice.rejectOutOfficeRequestAction, pending, { rejectionReason: "Trùng lịch" }, "[Reject Gate Pass Error]", "Có lỗi xảy ra khi từ chối đơn. Vui lòng thử lại sau."],
        ["leadA", outOffice.cancelOutOfficeByTeamLeadAction, pending, { cancelReason: CANCEL_REASON }, "[Team Lead Cancel Out Office Error]", "Không thể hủy đơn lúc này. Vui lòng thử lại sau."],
        ["staffA", outOffice.updatePendingOutOfficeRequestAction, pending, edit, "[Update Out Office Request Error]", "Không thể cập nhật đơn ra ngoài lúc này."],
        ["security", outOffice.confirmOutOfficeDepartureAction, today, {}, "[Confirm Out Office Departure Error]", "Không thể xác nhận lúc này. Vui lòng thử lại sau."],
        ["accountant", outOffice.confirmOutOfficeReturnAction, departed, {}, "[Confirm Out Office Return Error]", "Không thể xác nhận đơn lúc này. Vui lòng thử lại sau."],
        ["staffA", outOffice.confirmReturnByPhotoAction, departed, { photo }, "[Confirm Out Office Return Photo Error]", "Không thể tải ảnh lúc này. Vui lòng thử lại sau."],
        ["accountant", outOffice.cancelCompletedOutOfficeRequestAction, completed, { cancelReason: CANCEL_REASON }, "[Cancel Completed Request Error]", "Không thể huỷ đơn lúc này. Vui lòng thử lại sau."],
        ["staffA", outOffice.cancelApprovedEarlyDepartureAction, early, { cancelReason: CANCEL_REASON }, "[Cancel Approved Early Departure Error]", "Không thể hủy đơn về sớm lúc này. Vui lòng thử lại sau."],
        ["staffA", outOffice.convertEarlyDepartureToOutingAction, early, { endTime: "16:30", reasonType: "WORK" }, "[Convert Early Departure Error]", "Không thể đổi đơn lúc này. Vui lòng thử lại sau."],
      ];
      for (const [actor, action, id, fields, label, message] of cases) {
        const before = await snapshot(TABLE, id);
        expect(await run(actor, action, id, fields)).toEqual({ error: message });
        expect(log).toHaveBeenLastCalledWith(label, expect.anything());
        expect(await snapshot(TABLE, id)).toEqual(before);
      }
      expect(await create("staffB")).toEqual({ error: "Không thể tạo đơn xin ra ngoài lúc này. Vui lòng thử lại sau." });
      expect(await countRequests("staffB")).toBe(0);
      expect(refreshed()).toEqual([]);
    } finally {
      for (const table of ["approval_history", "request_change_history"]) {
        await pool.query(`ALTER TABLE ${table} DROP CONSTRAINT test_block`);
      }
      log.mockRestore();
    }
  });
});
