import { describe, expect, it } from "vitest";
import { monthlyHoursOff } from "@/lib/timesheet/diligence";
import type { DayCells } from "@/lib/timesheet/types";
import { knownDays, openDayOf, workedDay, workedMonth, workGroupOf, type DayOutings, type Session, type WorkGroup } from "@/lib/timesheet/work-rules";

const day = (timeIn: string, timeOut = "", night = ""): DayCells => [timeIn, timeOut, night, ""];
/** "giờ công+tăng ca", hoặc NONE/CHECK. */
const calc = (group: WorkGroup, cells: DayCells, work: Session[] = [], personal: Session[] = []) => {
  const worked = workedDay(cells, group, { work, personal });
  return typeof worked === "string" ? worked : `${worked.hours}+${worked.overtime}`;
};

describe("quy giờ chấm ra công", () => {
  it("nhận nhóm theo bộ phận, không phân biệt hoa thường", () => {
    expect(["Lái Xe", "LÁI XE", "Bảo Vệ VP", "Tạp vụ ĐL", "Lễ tân", "Tuyển dụng", ""].map(workGroupOf)).toEqual([
      "DRIVER", "DRIVER", "SERVICE", "SERVICE", "OFFICE", "OFFICE", "OFFICE",
    ]);
  });

  it.each([
    ["07:30", "18:00", "8+0"],
    ["07:18", "18:29", "8+0"],
    ["07:18", "18:30", "8+0.5"],
    ["07:18", "19:00", "8+1"],
    ["05:00", "22:00", "8+1"],
    ["07:20", "11:40", "4+0"],
    ["13:15", "18:00", "4+0"],
    ["09:00", "18:00", "6.5+0"],
    ["07:20", "15:15", "5+0"],
    ["07:31", "18:00", "7.5+0"],
    ["07:20", "17:59", "7.5+0"],
    ["07:20", "17:30", "7.5+0"],
    ["07:20", "17:15", "7+0"],
    ["07:20", "17:00", "7+0"],
  ])("nhân viên %s–%s là %s", (timeIn, timeOut, expected) => {
    expect(calc("OFFICE", day(timeIn, timeOut))).toBe(expected);
  });

  it.each([
    ["04:30", "20:00", "8+3"],
    ["06:00", "21:00", "8+3"],
    ["06:01", "20:00", "4+3"],
    ["09:30", "21:34", "4+3"],
    ["13:00", "20:00", "4+3"],
    ["17:00", "22:00", "4+3"],
    ["05:32", "09:34", "4+0"],
  ])("lái xe %s–%s là %s", (timeIn, timeOut, expected) => {
    expect(calc("DRIVER", day(timeIn, timeOut))).toBe(expected);
  });

  it.each([
    ["06:30", "19:00", "8+3"],
    ["06:31", "19:00", "7.5+3"],
    ["07:00", "20:00", "7.5+3"],
    ["07:01", "19:00", "7+3"],
    ["08:00", "19:00", "6.5+3"],
    ["07:00", "17:00", "7.5+0"],
    ["13:00", "20:00", "4+3"],
    ["06:20", "18:00", "8+2"],
    ["06:20", "17:10", "8+0"],
    ["04:18", "23:00", "8+3"],
    ["07:30", "17:00", "7+0"],
    ["06:30", "17:00", "8+0"],
    ["06:24", "12:36", "4+0"],
  ])("bảo vệ, tạp vụ %s–%s là %s", (timeIn, timeOut, expected) => {
    expect(calc("SERVICE", day(timeIn, timeOut))).toBe(expected);
  });

  it("nửa ngày nghỉ thì công không quá nửa ngày", () => {
    expect(calc("OFFICE", day("11:10", "19:19", "1/2KP"))).toBe("4+1");
    expect(calc("DRIVER", day("05:30", "20:00", "1/2P"))).toBe("4+3");
  });

  it("không đoán ngày thiếu giờ, chấm lặp, ca qua đêm; ngày chỉ có ký hiệu thì bỏ qua", () => {
    expect(calc("OFFICE", day("07:20"))).toBe("CHECK");
    expect(calc("OFFICE", day("07:28", "KCV"))).toBe("CHECK");
    expect(calc("DRIVER", day("05:44", "05:51"))).toBe("CHECK");
    expect(calc("DRIVER", day("17:01", "22:00"))).toBe("CHECK");
    expect(calc("DRIVER", day("06:03", "09:12"))).toBe("CHECK");
    expect(calc("SERVICE", day("19:00", "07:00"))).toBe("CHECK");
    expect(calc("SERVICE", day("17:05", "22:16"))).toBe("CHECK");
    expect(calc("OFFICE", day("P"))).toBe("NONE");
    expect(calc("OFFICE", day(""))).toBe("NONE");
  });

  it("đi việc công có đơn đã duyệt thì không trừ công, tăng ca vẫn theo giờ chấm", () => {
    const trip = (from: number, to: number): Session => [from * 60, to * 60];
    // Đi thẳng tới chỗ khách rồi mới về công ty; ra ngoài tới hết giờ; đi giữa ngày.
    expect(calc("OFFICE", day("10:00", "18:00"), [trip(7.5, 10)])).toBe("8+0");
    expect(calc("OFFICE", day("07:20", "15:00"), [trip(15, 18)])).toBe("8+0");
    expect(calc("OFFICE", day("07:20", "19:00"), [trip(14, 16)])).toBe("8+1");
    // Đơn chỉ bù đúng khung giờ của nó.
    expect(calc("OFFICE", day("10:30", "18:00"), [trip(7.5, 10)])).toBe("7.5+0");
    expect(calc("OFFICE", day("07:20", "15:00"), [trip(15, 17)])).toBe("7+0");
    // Chấm một lần, chấm lặp hoặc không chấm lần nào.
    expect(calc("OFFICE", day("07:20"), [trip(14, 18)])).toBe("8+0");
    expect(calc("OFFICE", day("18:40"), [trip(7.5, 11)])).toBe("8+0.5");
    expect(calc("OFFICE", day("07:20", "07:22"), [trip(14, 20)])).toBe("8+0");
    expect(calc("OFFICE", day(""), [trip(7.5, 18)])).toBe("8+0");
    expect(calc("OFFICE", day(""), [trip(7.5, 11), trip(15, 18)])).toBe("5+0");
    // Lái xe, bảo vệ.
    expect(calc("DRIVER", day("07:00", "20:00"), [trip(8, 10)])).toBe("8+3");
    expect(calc("DRIVER", day("05:30", "09:00"), [trip(14, 16)])).toBe("8+3");
    expect(calc("SERVICE", day("09:00", "19:00"), [trip(7.5, 9)])).toBe("8+3");
    // Ghi nghỉ mà có đơn việc công, ca qua đêm: để người xem.
    expect(calc("OFFICE", day("KP"), [trip(7.5, 18)])).toBe("CHECK");
    expect(calc("SERVICE", day("19:00", "07:00"), [trip(8, 10)])).toBe("CHECK");
  });

  it("ra ngoài việc riêng thì trừ phần rơi vào giờ làm, không trừ tăng ca", () => {
    const away = (from: number, to: number): Session[] => [[from * 60, to * 60]];
    const full = day("07:20", "19:00");
    expect(calc("OFFICE", full, [], away(9, 10))).toBe("7+1");
    expect(calc("OFFICE", full, [], [[540, 601]])).toBe("6.5+1");
    expect(calc("OFFICE", full, [], away(11, 14))).toBe("6+1");
    expect(calc("OFFICE", full, [], away(11.75, 13))).toBe("8+1");
    // Về sớm vì việc riêng: không trừ hai lần.
    expect(calc("OFFICE", day("07:20", "16:00"), [], away(16, 18))).toBe("6+0");
    // Vừa việc riêng vừa việc công trong ngày.
    expect(calc("OFFICE", day("07:20", "18:00"), away(14, 16), away(9, 10))).toBe("7+0");
    expect(calc("DRIVER", day("05:00", "20:00"), [], away(16, 17))).toBe("7+3");
    expect(calc("SERVICE", day("06:20", "19:00"), [], away(9, 10))).toBe("7+3");

    const outings = new Map<number, DayOutings>([[1, { work: [], personal: away(9, 10) }]]);
    const worked = workedMonth({ section: "IT", days: [full] }, "2026-12", new Set(), { outings });
    expect([worked.totals.dayHours, worked.personalDays, worked.tripDays]).toEqual([7, [1], []]);
  });

  it("cả tháng: đơn việc công chỉ tính tới ngày đã đủ dữ liệu", () => {
    const outings = new Map<number, DayOutings>([1, 2, 3].map((date) => [date, { work: [[450, 1080]], personal: [] }]));
    const days = [day("09:00", "18:00"), day("07:20", "18:00"), day("07:20"), day("")];
    const worked = workedMonth({ section: "IT", days }, "2026-12", new Set(), { openFrom: 3, outings });
    expect(worked.totals.dayHours).toBe(16);
    expect(worked.tripDays).toEqual([1]);
    expect(worked.checkDays).toEqual([]);
  });

  it("cả tháng: Chủ nhật tách riêng, giữ ký hiệu nghỉ, ngày đang chấm dở không báo", () => {
    // 05/12/2026 là Thứ 7, 06/12 là Chủ nhật.
    const days = [
      day("07:20", "19:00"), day("P"), day("07:20"), day("07:20", "11:40", "1/2P"), day(""),
      day("07:20", "19:00"), day("07:20"),
    ];
    const worked = workedMonth({ section: "IT", days }, "2026-12", new Set(), { openFrom: 7 });
    expect(worked.totals).toMatchObject({ workDays: 1.5, dayHours: 12, dayOvertime: 1, sundayDay: 8 });
    expect(worked.days[5]).toEqual(["8", "", "", ""]);
    expect(worked.checkDays).toEqual([3]);
    expect(worked.days[1][0]).toBe("P");
    expect(worked.days[3]).toEqual(["4", "", "1/2P", ""]);
  });

  it("giờ nghỉ tính chuyên cần: bỏ ngày chưa đủ dữ liệu, ngày cần xem tạm coi là đủ", () => {
    // 01/12/2026 là Thứ 3.
    const days = [day("07:20", "18:00"), day("07:20"), day("07:20", "17:00"), day("P"), day("07:20"), day("P")];
    const worked = workedMonth({ section: "IT", days }, "2026-12", new Set(), { openFrom: 5 });
    expect(worked.checkDays).toEqual([2]);
    expect(monthlyHoursOff([knownDays(worked, 5)], "2026-12")).toEqual([9]);
  });

  it("ngày cuối phần lớn chưa có giờ ra là ngày còn chấm dở", () => {
    const full = day("07:20", "18:00");
    const open = { days: [full, day("07:20"), day("")] };
    expect(openDayOf([open, open, { days: [full, full, day("")] }])).toBe(2);
    expect(openDayOf([open, { days: [full, full, day("")] }])).toBe(3);
    expect(openDayOf([{ days: [day("P")] }])).toBe(1);
  });
});
