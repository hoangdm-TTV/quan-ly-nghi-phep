import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import AdvancedReportSection from "@/components/dashboard/advanced-report-section";
import type { DashboardStatusFilters, ScopeReport } from "@/lib/dashboard/queries";

// Vitest dịch JSX thành React.createElement nhưng không tự thêm React như Next.
vi.stubGlobal("React", React);

/** Khối báo cáo chuyên sâu ở Tổng quan: con số nào, bấm vào mở danh sách nào. */
type Props = React.ComponentProps<typeof AdvancedReportSection>;
type Counts = ScopeReport["totals"];

const NO_FILTER: DashboardStatusFilters = { leaveStatus: "ALL", outOfficeStatus: "ALL" };
const FILTERED: DashboardStatusFilters = { leaveStatus: "PENDING", outOfficeStatus: "REJECTED" };

const warehouse = {
  departmentId: "d1",
  departmentName: "Kho",
  ...({
    leaveEmployees: 2, leaveApproved: 4, leaveFilteredEmployees: 3, leaveFilteredRequests: 5,
    outOfficeEmployees: 6, outOfficeApproved: 8, outOfficeCompleted: 9, outOfficeFilteredEmployees: 7, outOfficeTotal: 20,
  } as Counts),
};
const unassigned = {
  departmentId: null,
  departmentName: "Chưa có phòng",
  ...({
    leaveEmployees: 0, leaveApproved: 0, leaveFilteredEmployees: 0, leaveFilteredRequests: 0,
    outOfficeEmployees: 1, outOfficeApproved: 1, outOfficeCompleted: 2, outOfficeFilteredEmployees: 12, outOfficeTotal: 13,
  } as Counts),
};
const totals = {
  leaveEmployees: 2, leaveApproved: 4, leaveFilteredEmployees: 3, leaveFilteredRequests: 5,
  outOfficeEmployees: 7, outOfficeApproved: 9, outOfficeCompleted: 11, outOfficeFilteredEmployees: 19, outOfficeTotal: 1033,
} as Counts;

const week = {
  period: "Tuần 1", fromDate: "2026-03-01", toDate: "2026-03-07",
  leaveEmployees: 2, leaveRequests: 3, outOfficeEmployees: 4, outOfficeRequests: 5,
};
const props: Props = {
  report: {
    topLeaveEmployees: [{ employeeId: "u1", employeeName: "An", departmentName: "Kho", leaveDays: 4.5, leaveRequests: 3 }],
    topLeaveEmployeeTotal: 8,
    longLeaveCount: 1,
    longLeaveRequests: [{
      id: "l1", employeeName: "Bình", departmentName: "Kho", startDate: "2026-03-02", endDate: "2026-03-05", durationDays: 3.5,
    }],
    lateOutOfficeDetails: [{
      id: "o1", employeeName: "Chi", departmentName: "Kho", requestDate: "2026-03-04",
      scheduledStartTime: "09:00", scheduledEndTime: "11:00",
      actualDepartureAt: null, actualReturnAt: "2026-03-04 12:30", reason: null, delayMinutes: 90,
    }],
    lateOutOfficeReturns: 12,
    actualTracking: {
      completedCount: 6, onTimeCount: 5, lateCount: 1, overtimeCount: 2, overtimeMinutes: 75, returnWarningCount: 0,
    },
  },
  scopeReport: { departments: [unassigned, warehouse], totals },
  trend: [week],
  trendGrouping: "week",
  reportFrom: "2026-03-01",
  reportTo: "2026-03-31",
  statusFilters: NO_FILTER,
};

const render = (changes: Partial<Props> = {}) =>
  renderToStaticMarkup(React.createElement(AdvancedReportSection, { ...props, ...changes }));
const withReport = (changes: Partial<Props["report"]>) => render({ report: { ...props.report, ...changes } });
const textOf = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
/** Mọi link theo thứ tự trên trang: [nhãn cho trình đọc màn hình hoặc chữ hiện ra, địa chỉ]. */
const linksOf = (html: string) =>
  [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].map(([, attributes, content]) => [
    /aria-label="([^"]*)"/.exec(attributes)?.[1] ?? textOf(content),
    /href="([^"]*)"/.exec(attributes)?.[1].replaceAll("&amp;", "&"),
  ]);

describe.each([
  {
    name: "không lọc trạng thái", statusFilters: NO_FILTER,
    leave: "APPROVED_GROUP", outOffice: "TRACKED", completed: "COMPLETED", every: "ALL", ranking: "",
  },
  {
    name: "đang lọc trạng thái", statusFilters: FILTERED,
    leave: "PENDING", outOffice: "REJECTED", completed: "REJECTED", every: "REJECTED", ranking: "&leaveStatus=PENDING",
  },
])("bấm vào số liệu, $name", ({ statusFilters, leave, outOffice, completed, every, ranking }) => {
  it.each([
    ["trong kỳ đang xem", "2026-03-01", "2026-03-31", "&from=2026-03-01&to=2026-03-31"],
    ["mọi thời gian", undefined, undefined, ""],
  ])("%s", (_name, reportFrom, reportTo, period) => {
    const leaves = (rest: string) => `/dashboard/details?type=leave&status=${leave}&scope=report${rest}`;
    const outings = (status: string, rest: string) =>
      `/dashboard/details?type=out-office&status=${status}&scope=report${rest}`;

    expect(linksOf(render({ statusFilters, reportFrom, reportTo }))).toEqual([
      ["Xem đơn nghỉ phép Tuần 1", leaves("&from=2026-03-01&to=2026-03-07")],
      ["Xem đơn ra ngoài Tuần 1", outings(outOffice, "&from=2026-03-01&to=2026-03-07")],

      ["Kho", leaves(`${period}&departmentId=d1`)],
      ["Xem đơn nghỉ phép của Kho", leaves(`${period}&departmentId=d1`)],
      ["Xem đơn ra ngoài của Kho", outings(outOffice, `${period}&departmentId=d1`)],
      // Phòng không có ai nghỉ thì tên phòng mở danh sách ra ngoài.
      ["Chưa có phòng", outings(outOffice, `${period}&departmentId=none`)],
      ["Xem đơn nghỉ phép của Chưa có phòng", leaves(`${period}&departmentId=none`)],
      ["Xem đơn ra ngoài của Chưa có phòng", outings(outOffice, `${period}&departmentId=none`)],
      ["Xem tất cả đơn nghỉ phép trong kỳ", leaves(period)],
      ["Xem tất cả đơn ra ngoài trong kỳ", outings(outOffice, period)],

      // Danh sách đơn có 2 bản: thẻ trên điện thoại và dòng trong bảng.
      ["Xem danh sách", leaves(`&long=1${period}`)],
      ["Bình Kho 02/03/2026 – 05/03/2026 3,5 ngày", leaves(`&requestId=l1${period}`)],
      ["Bình", leaves(`&requestId=l1${period}`)],

      ["1 An Kho 4,5 3", leaves(`${period}&employeeId=u1`)],
      ["Xem tất cả (8)", `/dashboard/leave-ranking${`${period}${ranking}`.replace("&", "?")}`],

      ["1.033 đơn ra ngoài", outings(every, period)],
      ["6 đã xác nhận về", outings(completed, `&actual=1${period}`)],
      ["12 về muộn", outings(completed, `&late=1${period}`)],
      ["1 giờ 15 phút tăng ca (2 đơn)", outings(completed, `&actual=1&overtime=1${period}`)],

      [
        "Chi Kho · 04/03/2026 Hẹn 11:00 · Ghi nhận 12:30 04/03/2026 1 giờ 30 phút",
        outings(completed, `&late=1&actual=1&requestId=o1${period}`),
      ],
      ["Chi", outings(completed, `&late=1&actual=1&requestId=o1${period}`)],
      ["Xem tất cả (12)", outings(completed, `&late=1${period}`)],
    ]);
  });
});

describe("số liệu", () => {
  it("không lọc: đếm người và đơn đã duyệt", () => {
    const text = textOf(render());
    expect(text).toContain("Số người có đơn đã duyệt trong kỳ · theo tuần");
    expect(text).toContain("Kho 2 / 6 4 đơn nghỉ phép · 17 đơn ra ngoài");
    expect(text).toContain("Chưa có phòng 0 / 1 0 đơn nghỉ phép · 3 đơn ra ngoài");
    expect(text).toContain("Tổng 2 / 7 người 4 đơn nghỉ phép · 20 đơn ra ngoài");
  });

  it("đang lọc: đếm theo trạng thái đã chọn", () => {
    const text = textOf(render({ statusFilters: FILTERED, trendGrouping: "month" }));
    expect(text).toContain("Số người có đơn theo trạng thái đã chọn · theo tháng");
    expect(text).toContain("Kho 3 / 7 5 đơn nghỉ phép · 20 đơn ra ngoài");
    expect(text).toContain("Chưa có phòng 0 / 12 0 đơn nghỉ phép · 13 đơn ra ngoài");
    expect(text).toContain("Tổng 3 / 19 người 5 đơn nghỉ phép · 1.033 đơn ra ngoài");
  });

  it("chỉ lọc một loại đơn thì loại kia vẫn đếm đơn đã duyệt", () => {
    const leaveOnly = textOf(render({ statusFilters: { ...NO_FILTER, leaveStatus: "PENDING" } }));
    expect(leaveOnly).toContain("Kho 3 / 6 5 đơn nghỉ phép · 17 đơn ra ngoài");
    const outOfficeOnly = textOf(render({ statusFilters: { ...NO_FILTER, outOfficeStatus: "REJECTED" } }));
    expect(outOfficeOnly).toContain("Kho 2 / 7 4 đơn nghỉ phép · 20 đơn ra ngoài");
  });

  it("phòng ban xếp theo số người nghỉ đang hiện", () => {
    const sales = { ...warehouse, departmentId: "d2", departmentName: "Bán hàng", leaveEmployees: 1, leaveFilteredEmployees: 9 };
    const order = (statusFilters: DashboardStatusFilters) =>
      linksOf(render({ statusFilters, scopeReport: { departments: [unassigned, sales, warehouse], totals } }))
        .map(([label]) => label)
        .filter((label) => ["Kho", "Bán hàng", "Chưa có phòng"].includes(label as string));
    expect(order(NO_FILTER)).toEqual(["Kho", "Bán hàng", "Chưa có phòng"]);
    expect(order(FILTERED)).toEqual(["Bán hàng", "Kho", "Chưa có phòng"]);
  });

  it("biểu đồ: cột cao theo số lớn nhất, quá 8 kỳ thì cuộn từ kỳ mới nhất", () => {
    const short = render({ trend: Array.from({ length: 8 }, (_, index) => ({ ...week, period: `Tuần ${index + 1}` })) });
    expect(short).toContain("height:39%");
    expect(short).toContain("height:78%");
    expect(short).toContain('title="Tuần 8: nghỉ phép 2 người, 3 đơn; ra ngoài 4 người, 5 đơn"');
    expect(short).not.toContain('dir="rtl"');
    expect(render({ trend: Array.from({ length: 9 }, (_, index) => ({ ...week, period: `Tuần ${index + 1}` })) })).toContain('dir="rtl"');
  });

  it("chỉ mời xem tất cả khi danh sách bị cắt bớt", () => {
    const text = textOf(render());
    expect(text).toContain("Đang hiện 1/8 người");
    expect(text).toContain("Đang hiện 1/12 lượt về muộn gần nhất");
    expect(textOf(withReport({ topLeaveEmployeeTotal: 1, lateOutOfficeReturns: 1 }))).not.toMatch(/Đang hiện|Xem tất cả/);
  });

  it("tăng ca và ảnh cần xem lại giờ", () => {
    const tracking = (overtimeMinutes: number, returnWarningCount: number) =>
      textOf(withReport({ actualTracking: { ...props.report.actualTracking, overtimeMinutes, returnWarningCount } }));
    expect(tracking(0, 0)).toContain("về muộn 0 tăng ca (2 đơn)");
    expect(tracking(0, 0)).not.toContain("đơn ảnh cần xem lại giờ");
    expect(tracking(60, 3)).toContain("về muộn 1 giờ tăng ca (2 đơn) 3 đơn ảnh cần xem lại giờ");
  });

  it("chưa có dữ liệu: báo trống từng khối, không vẽ bảng rỗng", () => {
    const html = render({
      report: {
        ...props.report,
        topLeaveEmployees: [], topLeaveEmployeeTotal: 0, longLeaveCount: 0, longLeaveRequests: [],
        lateOutOfficeDetails: [], lateOutOfficeReturns: 0,
      },
      scopeReport: { departments: [], totals },
      trend: [],
    });
    const text = textOf(html);
    expect(text.match(/Chưa có dữ liệu trong kỳ\./g)).toHaveLength(2);
    expect(text).toContain("Chưa có dữ liệu phòng ban.");
    expect(text).toContain("Chưa có đơn phù hợp trong kỳ.");
    expect(text).toContain("Không có lượt về muộn trong kỳ.");
    expect(text).not.toContain("Tổng ");
    expect(html).not.toContain("<table");
    expect(linksOf(html)).toHaveLength(5);
  });
});
