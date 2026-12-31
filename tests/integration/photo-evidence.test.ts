/** Đồng ý cho dùng ảnh trước khi gửi, và Admin giữ ảnh của người đang khiếu nại. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { pool } from "@/lib/db/pool";
import { submitHourlyCheckAction } from "@/lib/hourly-checks/actions";
import { getHourlyMemberList } from "@/lib/hourly-checks/queries";
import { confirmReturnByPhotoAction } from "@/lib/out-office/actions";
import { readWatermarkTakenAt } from "@/lib/out-office/watermark-time";
import { agreePhotoNoticeAction, holdPhotosAction, releasePhotosAction } from "@/lib/photos/actions";
import { getPhotoHoldCandidates, getPhotoHolds } from "@/lib/photos/queries";
import { CONSENT_REQUIRED, PHOTO_NOTICE_VERSION } from "@/lib/photos/rules";
import { PNG_BYTES, actAs, createWorld, form, ids, newOutOffice, statusOf, type UserKey } from "./support/world";

vi.mock("@/lib/out-office/watermark-time", () => ({ readWatermarkTakenAt: vi.fn() }));

let photoNumber = 0;
const png = () => new File([new Uint8Array(PNG_BYTES), `${(photoNumber += 1)}`], "anh.png", { type: "image/png" });

beforeAll(createWorld);
afterAll(() => pool.end());
beforeEach(async () => {
  await pool.query("TRUNCATE hourly_checks, hourly_check_members, photo_holds, photo_consents, audit_logs");
  vi.mocked(readWatermarkTakenAt).mockReset().mockResolvedValue(null);
});

describe("đồng ý cho dùng ảnh", () => {
  const consents = async () =>
    (await pool.query("SELECT user_id, notice_version, agreed_at FROM photo_consents")).rows;
  const agree = (key: UserKey, version = String(PHOTO_NOTICE_VERSION)) => {
    actAs(key);
    return agreePhotoNoticeAction({}, form({ version }));
  };

  it("chưa đồng ý thì máy chủ không nhận ảnh chấm công và ảnh lúc về; đồng ý rồi thì nhận", async () => {
    await pool.query(
      "INSERT INTO hourly_check_members (user_id, starts_on, required_hours, auto_deduct) VALUES ($1, '2026-01-01', '{8}', TRUE)",
      [ids.staffA],
    );
    const outing = await newOutOffice("staffA", { status: "APPROVED", actual_departure_at: new Date(Date.now() - 60_000) });
    const check = () => submitHourlyCheckAction(form({ source: "CAMERA", photo: png() }));
    const comeBack = () => confirmReturnByPhotoAction(null, form({ requestId: outing, photo: png() }));
    // Người khác đồng ý, hoặc đồng ý bản cũ, thì không tính.
    await agree("peerA");
    await pool.query("INSERT INTO photo_consents (user_id, notice_version) VALUES ($1, $2)", [ids.staffA, PHOTO_NOTICE_VERSION - 1]);
    actAs("staffA");
    expect(await check()).toEqual({ error: CONSENT_REQUIRED });
    expect(await comeBack()).toEqual({ error: CONSENT_REQUIRED });
    expect((await pool.query("SELECT 1 FROM hourly_checks")).rows).toEqual([]);
    expect(await statusOf("out_office_requests", outing)).toBe("APPROVED");
    expect(readWatermarkTakenAt).not.toHaveBeenCalled();
    expect(await getHourlyMemberList()).toMatchObject([{ user_id: ids.staffA, has_agreed: false }]);

    expect((await agree("staffA")).success).toBeTruthy();
    expect(await getHourlyMemberList()).toMatchObject([{ user_id: ids.staffA, has_agreed: true }]);
    expect((await check()).success).toBeTruthy();
    expect(await comeBack()).toEqual({ success: true });
  });

  it("ghi đúng người, đúng bản, bấm lại không đổi ngày; bản thông báo khác thì phải tải lại trang", async () => {
    for (const version of [String(PHOTO_NOTICE_VERSION + 1), "0", ""]) {
      expect((await agree("staffA", version)).error).toContain("tải lại trang");
    }
    expect(await consents()).toEqual([]);
    await agree("staffA");
    const first = await consents();
    expect(first).toEqual([{ user_id: ids.staffA, notice_version: PHOTO_NOTICE_VERSION, agreed_at: expect.any(Date) }]);
    expect((await agree("staffA")).success).toBeTruthy();
    expect(await consents()).toEqual(first);
  });
});

describe("giữ ảnh khi khiếu nại", () => {
  const hold = (key: UserKey, fields: Record<string, string> = {}) => {
    actAs(key);
    return holdPhotosAction({}, form({ userId: ids.staffA, reason: "Khiếu nại công tháng 3", ...fields }));
  };
  const release = (key: UserKey, userId = ids.staffA) => {
    actAs(key);
    return releasePhotosAction({}, form({ userId }));
  };
  const logs = async () =>
    (await pool.query("SELECT actor_id, action, entity_type, entity_id, before_data, after_data FROM audit_logs ORDER BY created_at")).rows;

  it("chỉ Admin giữ và thôi giữ được", async () => {
    await hold("admin");
    for (const key of ["staffA", "leadA", "managerA", "accountant", "director"] as const) {
      expect((await hold(key, { reason: "khác" })).error).toContain("không có quyền");
      expect((await release(key)).error).toContain("không có quyền");
    }
    expect(await getPhotoHolds()).toMatchObject([{ user_id: ids.staffA, reason: "Khiếu nại công tháng 3" }]);
  });

  it("giữ, sửa lý do, thôi giữ đều có nhật ký; thôi giữ lần hai không ghi gì", async () => {
    expect((await hold("admin", { reason: "  Khiếu nại công tháng 3  " })).success).toBeTruthy();
    expect(await getPhotoHolds()).toEqual([{
      user_id: ids.staffA, full_name: "staffA", reason: "Khiếu nại công tháng 3", created_by_name: "admin", created_at: expect.any(Date),
    }]);
    expect((await hold("admin", { reason: "Thêm tháng 4" })).success).toBeTruthy();
    expect(await getPhotoHolds()).toMatchObject([{ reason: "Thêm tháng 4" }]);
    expect((await release("admin")).success).toBeTruthy();
    expect((await release("admin")).success).toBeTruthy();
    expect(await getPhotoHolds()).toEqual([]);

    const base = { actor_id: ids.admin, entity_type: "USER", entity_id: ids.staffA };
    expect(await logs()).toMatchObject([
      { ...base, action: "HOLD_PHOTOS", after_data: { reason: "Khiếu nại công tháng 3" } },
      { ...base, action: "HOLD_PHOTOS", after_data: { reason: "Thêm tháng 4" } },
      { ...base, action: "RELEASE_PHOTOS", before_data: { reason: "Thêm tháng 4", created_by: ids.admin } },
    ]);
  });

  it("từ chối khi thiếu người, thiếu lý do, lý do quá dài", async () => {
    expect((await hold("admin", { userId: "" })).error).toBe("Hãy chọn nhân viên.");
    expect((await hold("admin", { reason: "   " })).error).toBe("Hãy ghi lý do giữ ảnh.");
    expect((await hold("admin", { reason: "a".repeat(301) })).error).toContain("300 ký tự");
    expect((await release("admin", "abc")).error).toBe("Nhân viên không hợp lệ.");
    expect(await getPhotoHolds()).toEqual([]);
    expect(await logs()).toEqual([]);
  });

  it("chọn được cả người đã nghỉ việc hoặc bị khóa", async () => {
    await pool.query("UPDATE users SET employment_status = 'TERMINATED', is_active = FALSE WHERE id = $1", [ids.staffB]);
    try {
      const names = new Map((await getPhotoHoldCandidates()).map(({ id, full_name }) => [id, full_name]));
      expect(names.get(ids.staffA)).toBe("staffA");
      expect(names.get(ids.staffB)).toBe("staffB (đã nghỉ hoặc bị khóa)");
      expect((await hold("admin", { userId: ids.staffB })).success).toBeTruthy();
    } finally {
      await pool.query("UPDATE users SET employment_status = 'ACTIVE', is_active = TRUE WHERE id = $1", [ids.staffB]);
    }
  });
});
