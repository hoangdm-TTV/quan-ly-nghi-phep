import { describe, expect, it } from "vitest";
import type { LeaveStatus } from "@/lib/leave/workflow";
import { leaveStatusDisplay, outOfficeStatusDisplay } from "@/lib/requests/status-display";

describe("nhãn trạng thái đơn", () => {
  it("đơn ra ngoài và đơn về sớm đã duyệt chờ hai việc khác nhau", () => {
    expect(outOfficeStatusDisplay("APPROVED").label).toBe("Đã duyệt - Chờ xác nhận quy trình ra/về");
    expect(outOfficeStatusDisplay("APPROVED", "EARLY_DEPARTURE").label).toBe(
      "Đã duyệt - Chờ Bảo vệ xác nhận rời công ty",
    );
    expect(outOfficeStatusDisplay("PENDING", "EARLY_DEPARTURE")).toEqual({ label: "Chờ duyệt", tone: "warning" });
  });

  it("trạng thái lạ thì hiện nguyên mã, không lỗi", () => {
    expect(leaveStatusDisplay("OLD_CODE" as LeaveStatus)).toEqual({ label: "OLD_CODE", tone: "neutral" });
  });
});
