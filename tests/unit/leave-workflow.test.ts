import { describe, expect, it } from "vitest";
import { evaluateLeaveApproval, evaluateLeaveRejection } from "@/lib/leave/workflow";
import { doesRequireDirectorApproval } from "@/lib/leave/monthly-approval";
import { makeUser } from "./helpers";

const admin = makeUser("admin", ["ADMIN"]);
const director = makeUser("director", ["DIRECTOR"]);
const manager = makeUser("manager", ["MANAGER"]);
const otherManager = makeUser("other-manager", ["MANAGER"]);
const teamLead = makeUser("lead", ["TEAM_LEAD"]);
const staff = makeUser("staff", ["STAFF"], { manager_id: "manager" });
const staffUnderLead = makeUser("staff-2", ["STAFF"], { manager_id: "lead" });
const managerApplicant = makeUser("manager-2", ["MANAGER"], { manager_id: "director" });
const directorApplicant = makeUser("director-2", ["DIRECTOR"], { manager_id: "manager" });

describe("evaluateLeaveApproval", () => {
  it("không cho tự duyệt đơn của chính mình (kể cả Admin)", () => {
    const self = makeUser("admin", ["ADMIN"]);
    const result = evaluateLeaveApproval(admin, self, "PENDING", false);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("tự phê duyệt");
  });

  it("Admin duyệt đè đơn đang chờ hoặc đã qua cấp 1 → chờ bổ sung giấy tờ", () => {
    for (const status of ["PENDING", "APPROVED_BY_LEAD"] as const) {
      expect(evaluateLeaveApproval(admin, staff, status, true)).toEqual({
        allowed: true,
        nextStatus: "WAITING_FOR_DOC",
        action: "APPROVED_ADMIN",
      });
    }
  });

  it("không duyệt tiếp đơn đã kết thúc", () => {
    for (const status of ["WAITING_FOR_DOC", "COMPLETED", "REJECTED", "CANCELLED"] as const) {
      expect(evaluateLeaveApproval(admin, staff, status, false).allowed).toBe(false);
      expect(evaluateLeaveApproval(manager, staff, status, false).allowed).toBe(false);
    }
  });

  describe("đơn ngắn (không cần Giám đốc)", () => {
    it("Trưởng phòng trực tiếp duyệt một lần là xong", () => {
      expect(evaluateLeaveApproval(manager, staff, "PENDING", false)).toEqual({
        allowed: true,
        nextStatus: "WAITING_FOR_DOC",
        action: "APPROVED_LEAD",
      });
    });

    it("Trưởng phòng khác (không phải quản lý trực tiếp) không duyệt được", () => {
      const result = evaluateLeaveApproval(otherManager, staff, "PENDING", false);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("không được gán");
    });
  });

  describe("đơn dài (cần Giám đốc)", () => {
    it("Trưởng phòng duyệt cấp 1 → chuyển Giám đốc", () => {
      expect(evaluateLeaveApproval(manager, staff, "PENDING", true)).toMatchObject({
        allowed: true,
        nextStatus: "APPROVED_BY_LEAD",
        action: "APPROVED_LEAD",
      });
    });

    it("chỉ Giám đốc được duyệt cấp cuối", () => {
      expect(evaluateLeaveApproval(director, staff, "APPROVED_BY_LEAD", true)).toMatchObject({
        allowed: true,
        nextStatus: "WAITING_FOR_DOC",
        action: "APPROVED_DIRECTOR",
      });
      expect(evaluateLeaveApproval(manager, staff, "APPROVED_BY_LEAD", true).allowed).toBe(false);
    });

    it("Giám đốc không duyệt cấp 2 cho đơn không yêu cầu cấp 2", () => {
      const result = evaluateLeaveApproval(director, staff, "APPROVED_BY_LEAD", false);
      expect(result.allowed).toBe(false);
      expect(result.reason).toContain("không yêu cầu");
    });
  });

  it("Giám đốc duyệt đè mọi đơn đang chờ của nhân viên, hoàn tất luôn", () => {
    for (const requiresDirector of [true, false]) {
      expect(evaluateLeaveApproval(director, staff, "PENDING", requiresDirector)).toMatchObject({
        allowed: true,
        nextStatus: "WAITING_FOR_DOC",
        action: "APPROVED_DIRECTOR",
      });
    }
  });

  it("đơn của Trưởng phòng do Giám đốc (quản lý trực tiếp) duyệt một lần", () => {
    expect(evaluateLeaveApproval(director, managerApplicant, "PENDING", true)).toMatchObject({
      allowed: true,
      nextStatus: "WAITING_FOR_DOC",
    });
  });

  it("đơn của Giám đốc: người quản lý trực tiếp duyệt một lần, Giám đốc khác không duyệt đè", () => {
    expect(evaluateLeaveApproval(manager, directorApplicant, "PENDING", true)).toMatchObject({
      allowed: true,
      nextStatus: "WAITING_FOR_DOC",
    });
    expect(evaluateLeaveApproval(director, directorApplicant, "PENDING", true).allowed).toBe(false);
  });

  it("Trưởng nhóm không duyệt đơn nghỉ phép dù là quản lý trực tiếp", () => {
    const result = evaluateLeaveApproval(teamLead, staffUnderLead, "PENDING", false);
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("Chỉ Trưởng phòng hoặc Giám đốc");
  });

  it("xét theo danh sách vai trò (vai trò phụ MANAGER vẫn duyệt được)", () => {
    const leadAndManager = makeUser("manager", ["TEAM_LEAD", "MANAGER"]);
    expect(evaluateLeaveApproval(leadAndManager, staff, "PENDING", false).allowed).toBe(true);
  });

  it("người nộp có vai trò phụ DIRECTOR được xét như Giám đốc", () => {
    const applicant = makeUser("manager-3", ["MANAGER", "DIRECTOR"], { manager_id: "manager" });
    expect(evaluateLeaveApproval(director, applicant, "PENDING", true).allowed).toBe(false);
    expect(evaluateLeaveApproval(manager, applicant, "PENDING", true)).toMatchObject({
      allowed: true,
      nextStatus: "WAITING_FOR_DOC",
    });
  });
});

describe("evaluateLeaveRejection", () => {
  it("từ chối theo đúng thẩm quyền của bước duyệt", () => {
    expect(evaluateLeaveRejection(manager, staff, "PENDING", false)).toEqual({ allowed: true });
    expect(evaluateLeaveRejection(director, staff, "APPROVED_BY_LEAD", true)).toEqual({
      allowed: true,
    });
  });

  it("trả lý do khi không được từ chối", () => {
    const result = evaluateLeaveRejection(otherManager, staff, "PENDING", false);
    expect(result.allowed).toBe(false);
    expect(result.reason).toBeTruthy();
  });
});

describe("doesRequireDirectorApproval", () => {
  it("đơn trên 1 ngày luôn cần Giám đốc", () => {
    expect(doesRequireDirectorApproval(1.5, new Map(), [{ month: "2026-12", durationDays: 1.5 }])).toBe(
      true,
    );
  });

  it("đơn tối đa 1 ngày, tổng tháng chưa vượt 1 ngày → không cần", () => {
    expect(doesRequireDirectorApproval(1, new Map(), [{ month: "2026-12", durationDays: 1 }])).toBe(
      false,
    );
    expect(
      doesRequireDirectorApproval(0.5, new Map([["2026-12", 0.5]]), [
        { month: "2026-12", durationDays: 0.5 },
      ]),
    ).toBe(false);
  });

  it("cộng dồn trong tháng vượt 1 ngày → cần Giám đốc", () => {
    expect(
      doesRequireDirectorApproval(0.5, new Map([["2026-12", 1]]), [
        { month: "2026-12", durationDays: 0.5 },
      ]),
    ).toBe(true);
  });

  it("chỉ cộng dồn trong đúng tháng của đơn", () => {
    expect(
      doesRequireDirectorApproval(1, new Map([["2026-11", 3]]), [
        { month: "2026-12", durationDays: 1 },
      ]),
    ).toBe(false);
  });
});
