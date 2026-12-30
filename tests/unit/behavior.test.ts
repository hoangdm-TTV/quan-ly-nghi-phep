import { describe, expect, it } from "vitest";
import { sectionOfPath } from "@/lib/activity/sections";
import {
  behaviorRange,
  countsAsOneMonth,
  parseBehaviorSelection,
  shiftMonth,
  type BehaviorDateParams,
} from "@/lib/behavior/period";
import { getVietnamDateOnly } from "@/lib/leave/notice-period";
import { cleanStreakOf } from "@/lib/behavior/clean-streak";
import { noteEffect } from "@/lib/behavior/notes";
import { behaviorSettingsSchema, noteSchema } from "@/lib/behavior/schemas";
import { DEFAULT_BEHAVIOR_SETTINGS } from "@/lib/behavior/settings";
import { compareDepartments, levelChanges, rankStaff } from "@/lib/behavior/staff-list";
import { describeSignals, levelOf, summarizeSignals, type SignalCount } from "@/lib/behavior/signals";

const SETTINGS = DEFAULT_BEHAVIOR_SETTINGS;
const summarize = (rows: SignalCount[]) => summarizeSignals(rows, SETTINGS);
const signal = (kind: SignalCount["kind"], count: number, month = "2026-12", minutes = 0): SignalCount => ({
  kind,
  count,
  month,
  minutes,
});

describe("kỳ đánh giá", () => {
  const rangeOf = (params: BehaviorDateParams, today: string) =>
    behaviorRange(parseBehaviorSelection(params, today), today);
  const range = (fromDate: string, toDate: string, previousFrom: string, previousTo: string) => ({
    fromDate,
    toDate,
    previousFrom,
    previousTo,
  });

  // [tên, tham số URL, hôm nay, kỳ mong đợi]
  it.each<[string, BehaviorDateParams, string, ReturnType<typeof range>]>([
    ["ngày so với hôm trước", { view: "day", dayDate: "2026-03-01" }, "2026-12-29", range("2026-03-01", "2026-03-01", "2026-02-28", "2026-02-28")],
    ["tuần trọn vẹn", { view: "week", weekDate: "2026-12-16" }, "2026-12-29", range("2026-12-14", "2026-12-20", "2026-12-07", "2026-12-13")],
    ["tuần đang dở so với cùng các thứ tuần trước", { view: "week", weekDate: "2026-12-29" }, "2026-12-29", range("2026-12-28", "2026-12-29", "2026-12-21", "2026-12-22")],
    ["tháng trọn vẹn", { view: "month", month: "2026-02" }, "2026-03-05", range("2026-02-01", "2026-02-28", "2026-01-01", "2026-01-31")],
    ["tháng đang dở, qua năm mới", { view: "month", month: "2027-01" }, "2027-01-15", range("2027-01-01", "2027-01-15", "2026-12-01", "2026-12-15")],
    ["ngày 31 so với tháng ngắn hơn", { view: "month", month: "2026-03" }, "2026-03-30", range("2026-03-01", "2026-03-30", "2026-02-01", "2026-02-28")],
    ["năm đang dở", { view: "year", year: "2026" }, "2026-12-29", range("2026-01-01", "2026-12-29", "2025-01-01", "2025-12-29")],
    ["khoảng ngày so với khoảng liền trước", { view: "range", from: "2026-11-10", to: "2026-11-19" }, "2026-12-29", range("2026-11-10", "2026-11-19", "2026-10-31", "2026-11-09")],
    ["khoảng ngày vượt quá hôm nay thì dừng ở hôm nay", { view: "range", from: "2026-12-28", to: "2027-05-01" }, "2026-12-29", range("2026-12-28", "2026-12-29", "2026-12-26", "2026-12-27")],
    ["gõ nhầm năm quá xa", { view: "range", from: "0202-01-01", to: "2026-01-31" }, "2026-12-29", range("2020-01-01", "2026-01-31", "2013-11-30", "2019-12-31")],
  ])("%s", (_name, params, today, expected) => {
    expect(rangeOf(params, today)).toEqual(expected);
  });

  it("tham số trống, sai hoặc kỳ chưa tới thì về kỳ hiện tại", () => {
    const today = getVietnamDateOnly();
    const month = today.slice(0, 7);
    for (const params of [{}, { view: "all" }, { view: "month", month: "2099-01" }, { view: "month", month: "sai" }]) {
      expect(parseBehaviorSelection(params, today)).toMatchObject({ view: "month", month });
    }
    expect(parseBehaviorSelection({ view: "day", dayDate: "2099-01-01" }, today)).toMatchObject({ view: "day", dayDate: today });
  });

  it("đếm chung khi kỳ tới 31 ngày, dài hơn thì theo từng tháng", () => {
    expect(countsAsOneMonth({ fromDate: "2026-12-01", toDate: "2026-12-31" })).toBe(true);
    expect(countsAsOneMonth({ fromDate: "2026-11-30", toDate: "2026-12-31" })).toBe(false);
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
  });
});

describe("mức đánh giá", () => {
  it("đúng ngưỡng 3 và 5", () => {
    expect([0, 2, 3, 4, 5].map((count) => levelOf(count, SETTINGS))).toEqual(["NORMAL", "NORMAL", "WATCH", "WATCH", "ATTENTION"]);
  });
  it("cộng các loại trong cùng tháng, không cộng dồn các tháng", () => {
    expect(summarize([signal("LATE_ARRIVAL", 3), signal("REJECTED", 2)]).level).toBe("ATTENTION");
    const spread = summarize([signal("LATE_ARRIVAL", 2, "2026-11"), signal("LATE_ARRIVAL", 3)]);
    expect(spread).toMatchObject({ level: "WATCH", total: 5 });
  });
  it("theo ngưỡng Admin đặt", () => {
    const strict = { watchThreshold: 1, attentionThreshold: 2 };
    expect(summarizeSignals([signal("REJECTED", 2)], strict).level).toBe("ATTENTION");
  });
  it("nghỉ sát ngày nghỉ không tính vào mức", () => {
    expect(summarize([signal("NEAR_DAY_OFF", 9)])).toMatchObject({ level: "NORMAL", total: 0 });
  });
  it("mô tả lý do", () => {
    expect(describeSignals(summarize([signal("LATE_RETURN", 3, "2026-12", 70), signal("LATE_ARRIVAL", 5)]))).toBe(
      "Đi muộn 5 lần, ra ngoài về trễ 3 lần (tổng 1 giờ 10 phút)",
    );
    expect(describeSignals(summarize([]))).toBe("");
  });
});

it("nhận ra mục của app từ đường dẫn", () => {
  expect(["/", "/leave/new", "/dashboard/details", "/admin/behavior", "/login", "/constructor"].map(sectionOfPath)).toEqual([
    "HOME",
    "LEAVE",
    "REPORTS",
    "ADMIN",
    null,
    null,
  ]);
});

describe("cài đặt", () => {
  const errorOf = (patch: object) => behaviorSettingsSchema.safeParse({ ...SETTINGS, ...patch }).error?.issues[0]?.message;
  it("mặc định hợp lệ; từ chối ngưỡng ngược, giờ ngược, ô bỏ trống, loại dấu hiệu lạ", () => {
    expect(errorOf({})).toBeUndefined();
    expect(errorOf({ watchThreshold: "5", attentionThreshold: "5" })).toBe("Ngưỡng Cần chú ý phải lớn hơn ngưỡng Theo dõi.");
    expect(errorOf({ startTime: "18:00", endTime: "07:30" })).toBe("Giờ ra phải sau giờ vào.");
    expect(errorOf({ graceMinutes: undefined })).toBe("Số phút cho phép lệch phải là số nguyên từ 0 đến 120.");
    expect(errorOf({ startTime: "7h30" })).toBe("Giờ vào không hợp lệ.");
    expect(errorOf({ disabledSignals: ["NEAR_DAY_OFF"] })).toBeDefined();
  });
});

describe("danh sách và phòng ban", () => {
  const person = (id: string, department: string | null = null) => ({
    id,
    department_id: department,
    department_name: department && `Phòng ${department}`,
  });
  const people = [person("a", "1"), person("b", "1"), person("c", "2"), person("d")];
  const current = new Map([
    ["a", summarize([signal("LATE_ARRIVAL", 5)])],
    ["b", summarize([signal("LATE_ARRIVAL", 1)])],
    ["c", summarize([signal("LATE_ARRIVAL", 4)])],
  ]);
  const previous = new Map([
    ["b", summarize([signal("LATE_ARRIVAL", 3)])],
    ["c", summarize([signal("LATE_ARRIVAL", 5)])],
  ]);

  it("xếp người nhiều dấu hiệu trước, lọc theo mức", () => {
    expect(rankStaff(people, current).map(({ id }) => id)).toEqual(["a", "c", "b", "d"]);
    expect(rankStaff(people, current, "WATCH").map(({ id }) => id)).toEqual(["c"]);
  });
  it("ai mới lên mức, ai cải thiện", () => {
    const { newlyAttention, improved } = levelChanges(people, current, previous);
    expect(newlyAttention.map(({ id }) => id)).toEqual(["a"]);
    expect(improved.map(({ id }) => id)).toEqual(["b", "c"]);
  });
  it("trung bình mỗi người, cao trước", () => {
    expect(compareDepartments(people, current, previous)).toEqual([
      { id: "2", name: "Phòng 2", people: 1, attention: 0, average: 4, previousAverage: 5 },
      { id: "1", name: "Phòng 1", people: 2, attention: 1, average: 3, previousAverage: 1.5 },
      { id: null, name: "Chưa phân phòng ban", people: 1, attention: 0, average: 0, previousAverage: 0 },
    ]);
  });
});

describe("chuỗi tháng không có dấu hiệu", () => {
  const streak = (joined_on: string, last_signal: string | null, attendance_months: string[] = []) =>
    cleanStreakOf({ employee_id: "a", joined_on, last_signal, attendance_months }, "2026-12-29");
  it("chỉ cộng tháng trọn vẹn sau tháng có dấu hiệu hoặc tháng tạo tài khoản", () => {
    expect(streak("2026-10-26", null, ["2026-11", "2026-12"])).toMatchObject({ months: 1, since: "2026-11", checkedMonths: 1 });
    expect(streak("2025-01-01", "2026-08-31")).toMatchObject({ months: 3, since: "2026-09" });
    expect(streak("2020-01-01", null)).toMatchObject({ months: 12, since: "2025-12" });
  });
  it("có dấu hiệu trong tháng này thì chuỗi đứt", () => {
    expect(streak("2025-01-01", "2026-12-02").months).toBe(0);
  });
});

describe("ghi chú nhắc nhở", () => {
  it("so cùng số ngày trước và sau, không tính ngày trao đổi, hôm nay và loại tham khảo", () => {
    const events = ["2026-12-11", "2026-12-12", "2026-12-19", "2026-12-20", "2026-12-21", "2026-12-27", "2026-12-28", "2026-12-29"].map(
      (day) => ({ kind: "LATE_ARRIVAL" as const, day }),
    );
    expect(noteEffect([...events, { kind: "NEAR_DAY_OFF", day: "2026-12-22" }], "2026-12-20", "2026-12-29")).toEqual({
      days: 8,
      before: 2,
      after: 3,
    });
    expect(noteEffect(events, "2026-12-22", "2026-12-29")).toBeNull();
    expect(noteEffect(events, "2026-10-01", "2026-12-29")).toMatchObject({ days: 30 });
  });
  it("kiểm tra ngày và lý do", () => {
    const errorOf = (patch: object) =>
      noteSchema("2026-12-29").safeParse({
        userId: "11111111-1111-4111-8111-111111111111",
        talkedOn: "2026-12-29",
        reason: "Đi muộn",
        reviewOn: null,
        ...patch,
      }).error?.issues[0]?.message;
    expect(errorOf({})).toBeUndefined();
    expect(errorOf({ talkedOn: "2026-12-30" })).toBe("Ngày trao đổi không được ở tương lai.");
    expect(errorOf({ reviewOn: "2026-12-29" })).toBe("Ngày hẹn xem lại phải sau ngày trao đổi.");
    expect(errorOf({ reason: "   " })).toBe("Hãy ghi lý do trao đổi.");
    expect(errorOf({ reason: "x".repeat(501) })).toBe("Lý do tối đa 500 ký tự.");
  });
});
