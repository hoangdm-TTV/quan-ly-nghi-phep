/** Chấm công theo giờ trên ứng dụng: gửi ảnh, quyền xem ảnh, danh sách áp dụng, số giờ trừ. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as getPhoto } from "@/app/api/hourly-checks/[id]/photo/route";
import { getVietnamCurrentDate } from "@/lib/dashboard/date-filter";
import { addDays } from "@/lib/date-time";
import { pool } from "@/lib/db/pool";
import {
  deleteHourlyCheckAction, importHourlyMembersAction, moveHourlyMemberAction, removeHourlyMemberAction, rescheduleHourlyMembersAction, saveHourlyAdjustmentAction,
  saveHourlyMemberAction, submitHourlyCheckAction,
} from "@/lib/hourly-checks/actions";
import { getHourlyDeductions } from "@/lib/hourly-checks/deductions";
import { deleteExpiredPhotos } from "@/lib/hourly-checks/photo-cleanup";
import { getHourlyChecks, getHourlyDay, getOwnHourlyMember } from "@/lib/hourly-checks/queries";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { readWatermarkTakenAt } from "@/lib/out-office/watermark-time";
import { getCompanyAttendance } from "@/lib/timesheet/attendance";
import { PNG_BYTES, actAs, createWorld, form, ids, type UserKey } from "./support/world";

vi.mock("@/lib/out-office/watermark-time", () => ({ readWatermarkTakenAt: vi.fn() }));

const HOUR = 60 * 60_000;
const today = () => getVietnamCurrentDate();
let photoNumber = 0;
/** Mỗi lần một ảnh khác nhau, vì một ảnh chỉ dùng được một lần. */
const png = () => new File([new Uint8Array(PNG_BYTES), `${(photoNumber += 1)}`], "anh.png", { type: "image/png" });
const submit = (key: UserKey, fields: Record<string, string | Blob>) => {
  actAs(key);
  return submitHourlyCheckAction(form({ photo: png(), ...fields }));
};
const checks = async (key: UserKey) =>
  (await pool.query("SELECT * FROM hourly_checks WHERE user_id = $1 ORDER BY taken_at", [ids[key]])).rows;
/** Ghi thẳng một lần chấm lúc `clock` (HH:MM) của ngày `date`. */
const addCheck = async (key: UserKey, date: string, clock: string): Promise<string> =>
  (await pool.query(
    `INSERT INTO hourly_checks (user_id, work_date, hour, taken_at, time_source, photo_data, photo_type, photo_hash)
     VALUES ($1, $2, $3, $4, 'CAMERA', $5, 'image/png', $6) RETURNING id`,
    [ids[key], date, Number(clock.slice(0, 2)), `${date}T${clock}:00+07:00`, PNG_BYTES, `${key} ${date} ${clock}`],
  )).rows[0].id;
const deleteCheck = (key: UserKey, id: string, takenAt: string) => {
  actAs(key);
  return deleteHourlyCheckAction(null, form({ id, takenAt }));
};
const photoStatus = async (id: string, key: UserKey | null = "admin") => {
  actAs(key);
  return (await getPhoto(new Request("http://test"), { params: Promise.resolve({ id }) })).status;
};
const addMember = (key: UserKey, startsOn: string, hours: number[], autoDeduct = true) =>
  pool.query(
    "INSERT INTO hourly_check_members (user_id, starts_on, required_hours, auto_deduct) VALUES ($1, $2, $3, $4)",
    [ids[key], startsOn, hours, autoDeduct],
  );
const members = async (key: UserKey) =>
  (await pool.query(
    `SELECT starts_on::text, ends_on::text, required_hours, auto_deduct FROM hourly_check_members
      WHERE user_id = $1 ORDER BY starts_on`, [ids[key]],
  )).rows;

beforeAll(createWorld);
afterAll(() => pool.end());
beforeEach(async () => {
  await pool.query(
    `TRUNCATE hourly_checks, hourly_deleted_checks, hourly_check_members, hourly_check_adjustments, photo_holds,
              attendance_rows, sheet_tabs`,
  );
  vi.mocked(readWatermarkTakenAt).mockReset().mockResolvedValue(null);
});

describe("tự xóa ảnh quá hạn giữ", () => {
  const DATE = "2026-06-30";
  // Đúng hạn thì còn giữ, thêm một ngày mới xóa.
  const [KEPT_6, GONE_6] = ["2026-12-30", "2027-01-01"];
  const [KEPT_18, GONE_18] = ["2027-12-30", "2028-01-01"];

  it("ngày chấm đủ giữ 6 tháng; xóa ảnh nhưng giờ chấm và mã ảnh vẫn còn", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    const used = png();
    await submit("staffA", { source: "CAMERA", photo: used });
    const [{ id }] = await checks("staffA");
    await pool.query("UPDATE hourly_checks SET work_date = $1, hour = 8, taken_at = $2", [DATE, `${DATE}T08:15:59+07:00`]);
    expect(await deleteExpiredPhotos(KEPT_6)).toBe(0);
    expect(await photoStatus(id)).toBe(200);

    expect(await deleteExpiredPhotos(GONE_6)).toBe(1);
    expect(await deleteExpiredPhotos(GONE_6)).toBe(0);
    expect(await photoStatus(id)).toBe(404);
    expect(await getHourlyChecks(DATE, DATE, null)).toMatchObject([{ id, hour: 8, minute: 15, has_photo: false }]);
    expect((await submit("staffA", { source: "CAMERA", photo: used })).error).toBe("Ảnh này đã dùng để chấm công rồi.");
  });

  it.each<[string, (first: string, second: string) => Promise<unknown>]>([
    ["thiếu một giờ", (_first, second) => pool.query("DELETE FROM hourly_checks WHERE id = $1", [second])],
    ["chấm muộn một giờ", (_first, second) =>
      pool.query("UPDATE hourly_checks SET taken_at = $2 WHERE id = $1", [second, `${DATE}T09:16:00+07:00`])],
    ["Admin sửa số giờ trừ", async () => {
      actAs("admin");
      await saveHourlyAdjustmentAction(null, form({ userId: ids.staffA, date: DATE, hours: "0", note: "Máy hỏng" }));
    }],
    ["Admin xóa một lần chấm ngoài giờ phải chấm", async () => {
      const extra = await addCheck("staffA", DATE, "12:01");
      expect((await deleteCheck("admin", extra, new Date(`${DATE}T12:01:00+07:00`).toISOString())).success).toBeTruthy();
    }],
    ["không còn cài đặt giờ chấm", () => pool.query("DELETE FROM hourly_check_members")],
  ])("%s thì giữ 18 tháng cả ngày; người khác, ngày khác vẫn 6 tháng", async (_name, change) => {
    await addMember("staffA", "2026-01-01", [8, 9]);
    const first = await addCheck("staffA", DATE, "08:00");
    const second = await addCheck("staffA", DATE, "09:15");
    await change(first, second);
    await addMember("staffB", "2026-01-01", [8]);
    const others = [await addCheck("staffB", DATE, "08:00"), await addCheck("staffB", "2026-06-29", "08:00")];

    expect(await deleteExpiredPhotos(GONE_6)).toBe(2);
    expect(await Promise.all(others.map((id) => photoStatus(id)))).toEqual([404, 404]);
    expect(await photoStatus(first)).toBe(200);
    const left = async () => (await pool.query(
      `SELECT id FROM hourly_checks WHERE photo_data IS NOT NULL
       UNION ALL SELECT id FROM hourly_deleted_checks WHERE photo_data IS NOT NULL`,
    )).rows.length;
    const count = await left();
    expect(await deleteExpiredPhotos(KEPT_18)).toBe(0);
    expect(await deleteExpiredPhotos(GONE_18)).toBe(count);
    expect(await left()).toBe(0);
  });

  it("giờ chấm đổi giữa chừng: mỗi ngày xét theo giờ phải chấm của ngày đó", async () => {
    await pool.query(
      `INSERT INTO hourly_check_members (user_id, starts_on, ends_on, required_hours, auto_deduct)
       VALUES ($1, '2026-01-01', '2026-06-29', '{8}', TRUE), ($1, '2026-06-30', NULL, '{8,9}', TRUE)`,
      [ids.staffA],
    );
    const before = await addCheck("staffA", "2026-06-29", "08:00");
    const after = await addCheck("staffA", "2026-06-30", "08:00");
    expect(await deleteExpiredPhotos(GONE_6)).toBe(1);
    expect([await photoStatus(before), await photoStatus(after)]).toEqual([404, 200]);
  });

  it("đang giữ vì khiếu nại thì quá hạn cũng không xóa, kể cả ảnh Admin đã xóa; thôi giữ thì xóa", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    const kept = await addCheck("staffA", DATE, "08:00");
    const removed = await addCheck("staffA", "2026-06-29", "08:00");
    await deleteCheck("admin", removed, new Date("2026-06-29T08:00:00+07:00").toISOString());
    await addMember("staffB", "2026-01-01", [8]);
    await addCheck("staffB", DATE, "08:00");
    await pool.query("INSERT INTO photo_holds (user_id, reason) VALUES ($1, 'Khiếu nại')", [ids.staffA]);

    expect(await deleteExpiredPhotos("2030-01-01")).toBe(1);
    expect([await photoStatus(kept), await photoStatus(removed)]).toEqual([200, 200]);
    await pool.query("DELETE FROM photo_holds");
    expect(await deleteExpiredPhotos("2030-01-01")).toBe(2);
    expect([await photoStatus(kept), await photoStatus(removed)]).toEqual([404, 404]);
  });

  it("xóa hết dù nhiều hơn một đợt, một ngày nằm ở hai đợt cũng không sót", async () => {
    await addMember("staffA", "2026-01-01", Array.from({ length: 24 }, (_, hour) => hour));
    await pool.query(
      `INSERT INTO hourly_checks (user_id, work_date, hour, taken_at, time_source, photo_data, photo_type, photo_hash)
       SELECT $1, '2026-01-01'::date + n / 24, n % 24, '2026-01-01T00:00:00+07:00'::timestamptz + make_interval(hours => n), 'CAMERA', $2,
              'image/png', 'dot-' || n FROM generate_series(0, 455) n`,
      [ids.staffA, PNG_BYTES],
    );
    expect(await deleteExpiredPhotos("2026-12-30")).toBe(456);
  });
});

describe("gửi ảnh", () => {
  it("chụp trong ứng dụng: lấy giờ lúc bấm chụp và GPS, không gọi AI", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    const capturedAt = new Date(Date.now() - 60_000);
    const result = await submit("staffA", {
      source: "CAMERA", capturedAt: capturedAt.toISOString(), latitude: "21.0285", longitude: "105.8542", accuracy: "12.5",
    });
    expect(result.success).toContain("Đã chấm khung giờ");
    const [check] = await checks("staffA");
    expect(check).toMatchObject({ time_source: "CAMERA", latitude: 21.0285, longitude: 105.8542, accuracy_m: 12.5, taken_at: capturedAt });
    const local = await pool.query("SELECT EXTRACT(HOUR FROM $1::timestamptz AT TIME ZONE 'Asia/Ho_Chi_Minh')::int AS hour", [capturedAt]);
    expect(check.hour).toBe(local.rows[0].hour);
    expect(readWatermarkTakenAt).not.toHaveBeenCalled();
  });

  it.each([
    ["quá cũ", () => new Date(Date.now() - HOUR).toISOString()],
    ["ở tương lai", () => new Date(Date.now() + HOUR).toISOString()],
    ["sai dạng", () => "abc"],
  ])("giờ chụp do điện thoại gửi %s thì lấy giờ máy chủ; thiếu GPS vẫn nhận", async (_name, capturedAt) => {
    await addMember("staffA", "2026-01-01", [8]);
    const before = Date.now();
    expect((await submit("staffA", { source: "CAMERA", capturedAt: capturedAt(), latitude: "999" })).success).toBeTruthy();
    const [check] = await checks("staffA");
    expect(check.taken_at.getTime()).toBeGreaterThanOrEqual(before);
    expect(check.latitude).toBeNull();
  });

  it("ảnh Timemark: giờ theo ảnh, giữ lần sớm nhất của mỗi giờ, một ảnh chỉ dùng một lần", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    // Đầu giờ trước: còn chỗ để thử lần sớm hơn và muộn hơn trong cùng một giờ.
    const start = Math.floor(Date.now() / HOUR) * HOUR - HOUR;
    const upload = (minute: number, photo: File = png()) => {
      vi.mocked(readWatermarkTakenAt).mockResolvedValue(new Date(start + minute * 60_000));
      return submit("staffA", { source: "UPLOAD", photo });
    };
    const replaced = png();
    expect((await upload(20, replaced)).success).toContain("chấm muộn");
    const early = png();
    expect((await upload(5, early)).success).not.toContain("muộn");
    expect((await upload(9)).error).toContain("đã được chấm");
    expect((await upload(5, early)).error).toBe("Ảnh này đã dùng để chấm công rồi.");
    const rows = await checks("staffA");
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ time_source: "WATERMARK", taken_at: new Date(start + 5 * 60_000) });

    // Ảnh bị thay cũng tính là đã dùng, kể cả người khác gửi; chỉ lần thay ảnh mới ghi nhật ký.
    await addMember("staffB", "2026-01-01", [8]);
    expect((await submit("staffB", { source: "CAMERA", photo: replaced })).error).toBe("Ảnh này đã dùng để chấm công rồi.");
    const logs = (await pool.query("SELECT * FROM audit_logs WHERE action = 'REPLACE_HOURLY_CHECK' AND entity_id = $1", [rows[0].id])).rows;
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ actor_id: ids.staffA, before_data: { user_id: ids.staffA } });
    expect(new Date(logs[0].before_data.taken_at)).toEqual(new Date(start + 20 * 60_000));
  });

  it("chỉ lưu bản thu nhỏ của ảnh Timemark", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    vi.mocked(readWatermarkTakenAt).mockResolvedValue(new Date());
    const thumbnail = png();
    await submit("staffA", { source: "UPLOAD", thumbnail });
    expect((await checks("staffA"))[0].photo_data).toEqual(Buffer.from(await thumbnail.arrayBuffer()));
  });

  it("từ chối: không đọc được giờ, ảnh cũ, giờ tương lai, tệp sai, người không thuộc danh sách", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    const errorAt = async (takenAt: Date | null) => {
      vi.mocked(readWatermarkTakenAt).mockResolvedValue(takenAt);
      return (await submit("staffA", { source: "UPLOAD" })).error;
    };
    expect(await errorAt(null)).toContain("Không đọc được giờ");
    expect(await errorAt(new Date(Date.now() - 13 * HOUR))).toContain("quá 12 giờ");
    expect(await errorAt(new Date(Date.now() + HOUR))).toContain("muộn hơn giờ hiện tại");
    expect((await submit("staffA", { source: "CAMERA", photo: new File(["abc"], "a.png") })).error).toContain("JPEG hoặc PNG");
    expect((await submit("staffB", { source: "CAMERA" })).error).toContain("không thuộc danh sách");
    await addMember("staffB", addDays(today(), 1), [8]);
    expect((await submit("staffB", { source: "CAMERA" })).error).toContain("không thuộc danh sách");
    expect((await pool.query("SELECT 1 FROM hourly_checks")).rows).toEqual([]);
  });

  it("ảnh chỉ người chấm và Admin xem được", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    await submit("staffA", { source: "CAMERA" });
    const [{ id }] = await checks("staffA");
    const status = (key: UserKey | null) => photoStatus(id, key);
    expect([await status("staffA"), await status("admin")]).toEqual([200, 200]);
    expect([await status("peerA"), await status("managerA"), await status("accountant"), await status("director")]).toEqual([404, 404, 404, 404]);
    expect(await status(null)).toBe(401);
  });

  it("chỉ Admin xóa được lần chấm; ảnh giữ lại để đối chiếu, không tính công; xóa rồi thì chấm lại được", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    await addMember("staffB", "2026-01-01", [8]);
    const camera = { source: "CAMERA", latitude: "21.0285", longitude: "105.8542" };
    const photo = png();
    await submit("staffA", { ...camera, photo });
    await submit("staffB", camera);
    const [saved] = await checks("staffA");
    const { id, hour, taken_at } = saved;
    const remove = (key: UserKey, target: string, takenAt = taken_at.toISOString()) => deleteCheck(key, target, takenAt);
    for (const key of ["staffA", "managerA", "accountant", "director"] as const) {
      expect((await remove(key, id)).error).toContain("không có quyền");
    }
    expect((await remove("admin", "abc")).error).toBe("Lần chấm không hợp lệ.");
    expect((await remove("admin", id, "abc")).error).toBe("Lần chấm không hợp lệ.");
    expect(await checks("staffA")).toHaveLength(1);

    expect((await remove("admin", id)).success).toContain("Đã xóa lần chấm.");
    expect(await checks("staffA")).toHaveLength(0);
    expect(await checks("staffB")).toHaveLength(1);
    expect((await remove("admin", id)).error).toContain("đã được xóa trước đó");
    // Chuyển sang bảng riêng không thiếu cột nào; Admin thấy ai xóa và mở được ảnh, người khác thì không.
    expect((await pool.query("SELECT * FROM hourly_deleted_checks")).rows)
      .toEqual([{ ...saved, deleted_by: ids.admin, deleted_at: expect.any(Date) }]);
    const row = (await getHourlyDay(getVietnamDateOnly(taken_at))).find((person) => person.user_id === ids.staffA);
    expect(row).toMatchObject({ checks: [], deletedChecks: [{ id, hour, has_photo: true, deleted_by_name: "admin" }] });
    expect([await photoStatus(id, "admin"), await photoStatus(id, "staffA"), await photoStatus(id, "managerA")]).toEqual([200, 200, 404]);

    const logs = (await pool.query("SELECT * FROM audit_logs WHERE action = 'DELETE_HOURLY_CHECK' AND entity_id::text = $1", [id])).rows;
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({ actor_id: ids.admin, before_data: { user_id: ids.staffA, hour } });
    expect(Object.keys(logs[0].before_data)).not.toEqual(expect.arrayContaining(["photo_data"]));
    expect(logs[0].before_data).not.toHaveProperty("latitude");
    // Ảnh của lần chấm đã xóa không dùng lại được, kể cả người khác gửi.
    for (const key of ["staffA", "staffB"] as const) {
      expect((await submit(key, { ...camera, photo })).error).toBe("Ảnh này đã dùng để chấm công rồi.");
    }
    expect((await submit("staffA", camera)).success).toBeTruthy();
  });

  it("ảnh vừa được thay bằng ảnh chụp sớm hơn thì không xóa nhầm ảnh mới", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    const start = Math.floor(Date.now() / HOUR) * HOUR - HOUR;
    const upload = (minute: number) => {
      vi.mocked(readWatermarkTakenAt).mockResolvedValue(new Date(start + minute * 60_000));
      return submit("staffA", { source: "UPLOAD" });
    };
    const remove = (check: { id: string; taken_at: Date }) => deleteCheck("admin", check.id, check.taken_at.toISOString());
    await upload(40);
    const [seen] = await checks("staffA");
    await upload(5);
    const [current] = await checks("staffA");
    expect(current.id).toBe(seen.id);
    expect((await remove(seen)).error).toContain("ảnh chụp sớm hơn");
    expect(await checks("staffA")).toEqual([current]);
    expect((await pool.query("SELECT 1 FROM hourly_deleted_checks")).rows).toEqual([]);
    expect((await remove(current)).success).toContain("Đã xóa lần chấm.");
  });
});

describe("danh sách áp dụng", () => {
  const save = (fields: Record<string, string>, hours: number[] = [8, 9]) => {
    const data = form({ userId: ids.staffA, startsOn: today(), autoDeduct: "on", ...fields });
    hours.forEach((hour) => data.append("hours", String(hour)));
    return saveHourlyMemberAction(null, data);
  };

  it("chỉ Admin sửa được", async () => {
    for (const key of ["staffA", "managerA", "accountant", "director"] as const) {
      actAs(key);
      const results = await Promise.all([
        save({}), removeHourlyMemberAction(null, form({ userId: ids.staffA })), importHourlyMembersAction(null, form({ startsOn: today() })),
        saveHourlyAdjustmentAction(null, form({ userId: ids.staffA, date: today(), hours: "1" })),
        rescheduleHourlyMembersAction(null, form({ startsOn: today() })),
        moveHourlyMemberAction(null, form({ userId: ids.staffA, startsOn: today() })),
      ]);
      for (const result of results) expect(result.error).toContain("không có quyền");
    }
    expect(await members("staffA")).toEqual([]);
  });

  it("đổi giờ chấm giữ nguyên các ngày đã qua; bỏ khỏi danh sách thì đóng từ hôm nay", async () => {
    await addMember("staffA", "2026-01-01", [8]);
    actAs("admin");
    const tomorrow = addDays(today(), 1);
    expect((await save({ startsOn: tomorrow }, [10, 9, 9])).success).toBeTruthy();
    expect(await members("staffA")).toEqual([
      { starts_on: "2026-01-01", ends_on: today(), required_hours: [8], auto_deduct: true },
      { starts_on: tomorrow, ends_on: null, required_hours: [9, 10], auto_deduct: true },
    ]);
    expect((await removeHourlyMemberAction(null, form({ userId: ids.staffA }))).success).toBeTruthy();
    expect(await members("staffA")).toEqual([
      { starts_on: "2026-01-01", ends_on: addDays(today(), -1), required_hours: [8], auto_deduct: true },
    ]);
    expect(await getOwnHourlyMember(ids.staffA)).toBeNull();
  });

  it("đổi ngày áp dụng một lượt cho người chưa bắt đầu, không đụng người đang chấm", async () => {
    const tomorrow = addDays(today(), 1);
    const later = addDays(today(), 10);
    await addMember("staffA", tomorrow, [8]);
    await addMember("staffB", tomorrow, [9], false);
    await addMember("peerA", "2026-01-01", [8]);
    actAs("admin");
    await save({ userId: ids.peerA, startsOn: tomorrow }, [10]);
    const peer = await members("peerA");
    const move = (startsOn: string) => rescheduleHourlyMembersAction(null, form({ startsOn }));
    expect((await move(later)).success).toContain("2 người");
    expect(await members("staffB")).toEqual([{ starts_on: later, ends_on: null, required_hours: [9], auto_deduct: false }]);
    expect((await move(today())).success).toContain("2 người");
    expect(await members("staffA")).toEqual([{ starts_on: today(), ends_on: null, required_hours: [8], auto_deduct: true }]);
    expect(await members("peerA")).toEqual(peer);
    expect((await move(later)).error).toContain("đã bắt đầu");
  });

  it("dời ngày của một người chưa bắt đầu thì bỏ hẳn ngày cũ", async () => {
    await addMember("staffA", addDays(today(), 1), [8]);
    actAs("admin");
    const later = addDays(today(), 10);
    expect((await save({ startsOn: later })).success).toBeTruthy();
    expect(await members("staffA")).toEqual([{ starts_on: later, ends_on: null, required_hours: [8, 9], auto_deduct: true }]);
  });

  it("đổi ngày bắt đầu của một người sang ngày đã qua hoặc sắp tới, kể cả khi đang chấm", async () => {
    await addMember("staffA", "2026-06-01", [8]);
    actAs("admin");
    const move = (startsOn: string) => moveHourlyMemberAction(null, form({ userId: ids.staffA, startsOn }));
    const row = (starts_on: string, ends_on: string | null, hours: number[]) => ({ starts_on, ends_on, required_hours: hours, auto_deduct: true });
    const later = addDays(today(), 10);
    expect((await move(later)).success).toBeTruthy();
    expect(await members("staffA")).toEqual([row(later, null, [8])]);
    expect((await move("2026-03-01")).success).toBeTruthy();
    expect(await members("staffA")).toEqual([row("2026-03-01", null, [8])]);
    // Đã đổi giờ chấm từ 01/06: dời ngày đổi thì đoạn cũ co giãn theo, không hở và không chồng ngày.
    expect((await save({ startsOn: "2026-06-01" }, [9])).success).toBeTruthy();
    expect((await move("2026-07-01")).success).toBeTruthy();
    expect(await members("staffA")).toEqual([row("2026-03-01", "2026-06-30", [8]), row("2026-07-01", null, [9])]);
    expect((await move("2026-04-01")).success).toBeTruthy();
    expect(await members("staffA")).toEqual([row("2026-03-01", "2026-03-31", [8]), row("2026-04-01", null, [9])]);
    expect((await move("2026-02-01")).success).toBeTruthy();
    expect(await members("staffA")).toEqual([row("2026-02-01", null, [9])]);
    expect((await moveHourlyMemberAction(null, form({ userId: ids.staffB, startsOn: today() }))).error).toContain("không còn trong danh sách");
  });

  it("từ chối ngày sai, không chọn giờ, không chọn người", async () => {
    actAs("admin");
    expect((await save({ startsOn: "2026-02-30" })).error).toContain("ngày bắt đầu");
    expect((await save({}, [])).error).toContain("ít nhất một giờ");
    expect((await save({ userId: "" })).error).toContain("chọn nhân viên");
    expect(await members("staffA")).toEqual([]);
  });

  it("lấy từ Google Sheet: theo mẫu của nhóm, giữ người đã có, báo người chưa có tài khoản", async () => {
    await addMember("peerA", "2026-01-01", [20]);
    const people: Array<[string, UserKey | null, string]> = [
      ["An Bảo Vệ", "staffA", "Bảo vệ VP"], ["Bình Quản Lý", "staffB", "Quản lý"], ["Chi Lễ Tân", "peerA", "Lễ Tân"], ["Dũng Chưa Có", null, "Lễ Tân"],
    ];
    const blank = JSON.stringify(Array.from({ length: 30 }, () => ["", "", "", ""]));
    for (const [index, [name, key]] of people.entries()) {
      await pool.query(
        "INSERT INTO attendance_rows (month, row_order, user_id, employee_name, section, days) VALUES ('2026-11-01', $1, $2, $3, '', $4)",
        [index, key && ids[key], name, blank],
      );
    }
    const lines = [["STT", "Họ tên", "02/11/2026", "Số tiếng bị trừ"], ...people.map(([name, , section]) => ["1", name, section, "0"])];
    await pool.query("INSERT INTO sheet_tabs (position, name, hidden, rows) VALUES (0, 'Check theo tiếng', FALSE, $1)", [
      JSON.stringify(lines.map((cells, index) => ({ n: index + 1, cells }))),
    ]);
    actAs("admin");
    const result = await importHourlyMembersAction(null, form({ startsOn: today() }));
    expect(result.success).toContain("Đã thêm 2 người");
    expect(result.success).toContain("Dũng Chưa Có");
    expect(await members("staffA")).toMatchObject([{ auto_deduct: true, required_hours: [8, 9, 10, 11, 12, 13, 14, 15, 16, 17] }]);
    expect(await members("staffB")).toMatchObject([{ auto_deduct: false }]);
    expect(await members("peerA")).toMatchObject([{ required_hours: [20] }]);
  });
});

describe("số giờ trừ", () => {
  it("trước ngày áp dụng theo sheet, từ ngày áp dụng theo ứng dụng, Admin sửa thì theo Admin", async () => {
    const worked = ["07:00", "18:30", "", ""];
    const days = Array.from({ length: 30 }, (_, index) => (index < 6 ? worked : ["", "", "", ""]));
    days[5] = ["07:00", "", "", ""];
    for (const [index, key] of (["staffA", "staffB"] as const).entries()) {
      await pool.query(
        "INSERT INTO attendance_rows (month, row_order, user_id, employee_name, section, days) VALUES ('2026-11-01', $1, $2, $3, 'Lễ tân', $4)",
        [index, ids[key], key, JSON.stringify(days)],
      );
    }
    const lines = ["02/11/2026", "03/11/2026"].flatMap((date) => [["STT", "Họ tên", date, "Số tiếng bị trừ"], ["1", "staffA", "Lễ Tân", "5"]]);
    await pool.query("INSERT INTO sheet_tabs (position, name, hidden, rows) VALUES (0, 'Lễ tân', FALSE, $1)", [
      JSON.stringify(lines.map((cells, index) => ({ n: index + 1, cells }))),
    ]);
    await addMember("staffA", "2026-11-03", [8, 9, 10]);
    await addMember("staffB", "2026-11-03", [8, 9, 10], false);
    // Ngày 3: chấm 8h đúng giờ, 9h muộn, thiếu 10h. Ngày 4: không chấm lần nào.
    await addCheck("staffA", "2026-11-03", "08:05");
    await addCheck("staffA", "2026-11-03", "09:16");
    actAs("admin");
    const adjust = (key: UserKey, date: string, hours: string) =>
      saveHourlyAdjustmentAction(null, form({ userId: ids[key], date, hours, note: "Máy hỏng" }));
    expect((await adjust("staffA", "2026-11-05", "0.5")).success).toBeTruthy();
    expect((await adjust("staffB", "2026-11-04", "1")).success).toBeTruthy();
    expect((await adjust("staffA", "2026-11-02", "1")).error).toContain("không phải chấm");
    expect((await adjust("staffA", "2026-11-05", "0.3")).error).toContain("nửa giờ");

    const company = await getCompanyAttendance("2026-11");
    const read = async () => {
      const all = await getHourlyDeductions(company, "2026-11", undefined);
      return company.map((row) => [2, 3, 4, 5, 6].map((day) => all.get(row.id)?.get(day)?.hours));
    };
    expect(await read()).toEqual([[5, 2, 3, 0.5, 0], [undefined, 0, 1, 0, 0]]);
    await adjust("staffA", "2026-11-05", "");
    expect((await read())[0]).toEqual([5, 2, 3, 3, 0]);

    const day = await getHourlyDay("2026-11-03");
    expect(day.map((row) => [row.full_name, row.missed, row.auto_deduct])).toEqual([["staffA", [9, 10], true], ["staffB", [8, 9, 10], false]]);
    expect((await getHourlyDay("2026-11-06"))[0]).toMatchObject({ shift: null, missed: [] });
  });
});
