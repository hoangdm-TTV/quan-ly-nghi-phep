import { describe, expect, it } from "vitest";
import type { DayCells } from "@/lib/timesheet/types";
import { workedMonth } from "@/lib/timesheet/work-rules";
import { standardWorkDays, workedView } from "@/lib/timesheet/worked-view";

const DAYS = 31;
const month = "2026-12";
const rowOf = (name: string, section: string, days: DayCells[]) => {
  const row = {
    employee_code: "NV1", employee_name: name, section,
    days: Array.from({ length: DAYS }, (_, index): DayCells => days[index] ?? ["", "", "", ""]),
  };
  return { ...row, worked: workedMonth(row, month, new Set()) };
};

describe("bảng công tạm tính theo dạng sheet", () => {
  // Ngày 6/12/2026 là Chủ nhật.
  const an = rowOf("An", "IT", [
    ["07:20", "19:00", "", ""], ["P", "", "", ""], ["07:20", "", "", ""], ["07:20", "11:40", "1/2P", ""],
    ["", "", "", ""], ["07:20", "18:30", "", ""],
  ]);
  const binh = rowOf("Bình", "Lái xe", [["05:00", "20:00", "", ""]]);
  const view = workedView([an], [an.worked, binh.worked], month, new Set(), 20);
  const columnOf = (label: string, after = 0) => view.columns.findIndex((item, index) => index >= after && item.label === label);

  it("mỗi người 5 dòng, đủ ngày và cột tổng", () => {
    const [person] = view.people;
    expect(person.stt).toBe("21");
    expect(person.details).toEqual(["NV1", "IT", "Cần xem ngày 3"]);
    expect(person.rows.map((row) => row.cells[0])).toEqual(["Ca ngày", "Tăng ca ngày", "Ca đêm", "Tăng ca đêm", "Tiền ăn"]);
    expect(person.rows[0].cells.slice(1, 7)).toEqual(["8", "P", "?", "4", "", "8"]);
    expect(person.rows[1].cells.slice(1, 7)).toEqual(["1", "", "", "", "", ""]);
    expect(person.rows[2].cells[4]).toBe("1/2P");
    expect(person.rows[0].cells.slice(DAYS + 1)).toEqual(["1.5", "12", "1", "-", "-", "8", "-", "-", "-"]);
  });

  it("tiêu đề ghi thứ, công chuẩn và tổng của mọi người khớp bộ lọc", () => {
    expect(view.columns).toHaveLength(DAYS + 9);
    expect(view.columns[5]).toMatchObject({ label: "6", weekday: "CN", index: 6 });
    expect(view.columns[columnOf("Ngày công")].weekday).toBe("27");
    expect(view.columns[columnOf("Ca ngày")].weekday).toBe("20");
    expect(view.columns[columnOf("TCN")].weekday).toBe("4");
    expect(standardWorkDays(month, new Set([1, 6]))).toBe(26);
  });
});
