import { describe, expect, it } from "vitest";
import { mergeAttendance, type AttendanceRow } from "@/lib/timesheet/merge-attendance";
import type { DayCells } from "@/lib/timesheet/types";

const row = (employeeName: string, days: DayCells[], extra: Partial<AttendanceRow> = {}): AttendanceRow => ({
  userId: null, employeeCode: "NV1", employeeName, section: "", days, ...extra,
});
const IN_OUT: DayCells = ["07:18", "18:02", "", ""];
const NONE: DayCells = ["", "", "", ""];
const daysOf = (rows: AttendanceRow[] | null) => rows?.map((item) => item.days);

describe("giữ giờ chấm công", () => {
  const old = [row("Nguyễn An", [IN_OUT, IN_OUT, ["P", "", "", ""]], { id: "a" })];

  it("file đổi sang số công, một phần hay toàn bộ: không mất giờ nào, không lẫn số giờ công", () => {
    const partly = [row("Nguyễn An", [["8", "18:02", "", ""], ["07:30", "18:02", "", ""], NONE])];
    expect(daysOf(mergeAttendance(old, partly, "SYNC"))).toEqual([[IN_OUT, ["07:30", "18:02", "", ""], ["P", "", "", ""]]]);
    const all = [row("Nguyễn An", [["8", "1", "", ""], ["KP", "", "", ""], ["P", "", "", ""]])];
    const merged = mergeAttendance(old, all, "SYNC");
    expect(daysOf(merged)).toEqual([[IN_OUT, IN_OUT, ["P", "", "", ""]]]);
    expect(merged![0].id).toBe("a");
    expect(daysOf(mergeAttendance(old, [row("Nguyễn An", [NONE, NONE, NONE])], "SYNC"))).toEqual(daysOf(old));
  });

  it("file còn nguyên giờ vào/ra: sửa hay xoá trong file thì theo file", () => {
    const fixed = [row("Nguyễn An", [["07:20", "", "", ""], NONE, NONE])];
    expect(daysOf(mergeAttendance(old, fixed, "SYNC"))).toEqual([[["07:20", "", "", ""], NONE, NONE]]);
  });

  it("file tải tay chỉ điền chỗ thiếu", () => {
    const upload = [row("Nguyễn An", [["09:99", "", "", ""], ["", "", "19:00", ""], NONE])];
    expect(daysOf(mergeAttendance(old, upload, "UPLOAD"))).toEqual([[IN_OUT, ["07:18", "18:02", "19:00", ""], ["P", "", "", ""]]]);
  });

  it("nhận ra cùng người khi thêm mã hoặc sửa họ đệm; mã chuyển cho người khác thì tách riêng", () => {
    const merge = (next: AttendanceRow, before = old) =>
      mergeAttendance(before, [next], "SYNC")!.map((item) => [item.employeeName, item.id]);
    expect(merge(row("Nguyen An", [NONE, NONE, NONE], { employeeCode: null }))).toEqual([["Nguyen An", "a"]]);
    expect(merge(row("Nguyễn Văn An", [NONE, NONE, NONE]))).toEqual([["Nguyễn Văn An", "a"]]);
    expect(merge(row("Trần Bình", [NONE, NONE, NONE]))).toEqual([["Trần Bình", undefined], ["Nguyễn An", "a"]]);
  });

  it("chưa lưu tháng này: chỉ bắt đầu giữ khi file chủ yếu là giờ chấm", () => {
    const hours: DayCells = ["8", "1", "", ""];
    expect(mergeAttendance([], [row("A", [hours, hours, ["07:18", "", "", ""]])], "SYNC")).toBeNull();
    expect(mergeAttendance([], [row("A", [NONE])], "UPLOAD")).toBeNull();
    expect(daysOf(mergeAttendance([], [row("A", [IN_OUT, ["8", "", "", ""]])], "SYNC"))).toEqual([[IN_OUT, NONE]]);
  });
});
