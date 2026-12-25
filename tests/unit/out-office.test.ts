import { describe, expect, it } from "vitest";
import {
  canChangeApprovedEarlyDeparture,
  canTeamLeadCancelOutOffice,
  evaluateOutOfficeApproval,
  evaluateOutOfficeRejection,
} from "@/lib/out-office/workflow";
import { calculateEstimatedHours, parseTimeToMinutes } from "@/lib/out-office/calculator";
import {
  describeDeviation,
  describeOvertime,
  formatMinutesVN,
} from "@/lib/out-office/time-deviation";
import {
  detectReturnPhotoType,
  getReturnPhotoWarning,
  minutesBetweenDates,
  parseWatermarkAnswer,
} from "@/lib/out-office/return-photo";
import { makeUser } from "./helpers";

const admin = makeUser("admin", ["ADMIN"]);
const director = makeUser("director", ["DIRECTOR"]);
const manager = makeUser("manager", ["MANAGER"]);
const lead = makeUser("lead", ["TEAM_LEAD"], { led_team_ids: ["team-a"] });
const staffTeamA = makeUser("staff-a", ["STAFF"], { team_id: "team-a", manager_id: "manager" });
const staffTeamB = makeUser("staff-b", ["STAFF"], { team_id: "team-b", manager_id: "manager" });
const directReportOfLead = makeUser("staff-c", ["STAFF"], { team_id: "team-b", manager_id: "lead" });

describe("evaluateOutOfficeApproval", () => {
  it("không tự duyệt đơn của mình", () => {
    expect(evaluateOutOfficeApproval(lead, makeUser("lead", ["TEAM_LEAD"]), "PENDING").allowed).toBe(
      false,
    );
  });

  it("Admin và Giám đốc duyệt đè mọi đơn đang chờ", () => {
    expect(evaluateOutOfficeApproval(admin, staffTeamB, "PENDING")).toEqual({
      allowed: true,
      nextStatus: "APPROVED",
      action: "APPROVED_ADMIN",
    });
    expect(evaluateOutOfficeApproval(director, staffTeamB, "PENDING")).toMatchObject({
      allowed: true,
      action: "APPROVED_DIRECTOR",
    });
  });

  it("đơn của Giám đốc: chỉ quản lý trực tiếp hoặc Admin xử lý, Giám đốc khác không duyệt đè", () => {
    const applicant = makeUser("director-2", ["DIRECTOR"], { manager_id: "manager" });
    expect(evaluateOutOfficeApproval(director, applicant, "PENDING").allowed).toBe(false);
    expect(evaluateOutOfficeRejection(director, applicant, "PENDING").allowed).toBe(false);
    expect(evaluateOutOfficeApproval(manager, applicant, "PENDING").allowed).toBe(true);
    expect(evaluateOutOfficeApproval(admin, applicant, "PENDING").allowed).toBe(true);
    const reportOfDirector = { ...applicant, manager_id: "director" };
    expect(evaluateOutOfficeApproval(director, reportOfDirector, "PENDING").allowed).toBe(true);
  });

  it("Trưởng nhóm duyệt thành viên team mình phụ trách hoặc người mình quản lý trực tiếp", () => {
    expect(evaluateOutOfficeApproval(lead, staffTeamA, "PENDING")).toMatchObject({
      allowed: true,
      nextStatus: "APPROVED",
      action: "APPROVED_LEAD",
    });
    expect(evaluateOutOfficeApproval(lead, directReportOfLead, "PENDING").allowed).toBe(true);
  });

  it("Trưởng nhóm không duyệt người ngoài team", () => {
    const result = evaluateOutOfficeApproval(lead, staffTeamB, "PENDING");
    expect(result.allowed).toBe(false);
    expect(result.reason).toContain("không thuộc team");
  });

  it("Trưởng phòng chỉ duyệt nhân viên có mình là quản lý trực tiếp", () => {
    expect(evaluateOutOfficeApproval(manager, staffTeamB, "PENDING").allowed).toBe(true);
    expect(evaluateOutOfficeApproval(manager, directReportOfLead, "PENDING").allowed).toBe(false);
  });

  it("không duyệt lại đơn không còn ở trạng thái chờ", () => {
    for (const status of ["APPROVED", "RECORDED", "REJECTED", "COMPLETED", "CANCELLED"] as const) {
      expect(evaluateOutOfficeApproval(admin, staffTeamA, status).allowed).toBe(false);
    }
  });
});

describe("evaluateOutOfficeRejection", () => {
  it("cho phép người có thẩm quyền từ chối đơn đang chờ", () => {
    expect(evaluateOutOfficeRejection(director, staffTeamB, "PENDING")).toEqual({ allowed: true });
    expect(evaluateOutOfficeRejection(lead, staffTeamA, "PENDING")).toEqual({ allowed: true });
    expect(evaluateOutOfficeRejection(manager, staffTeamB, "PENDING")).toEqual({ allowed: true });
  });

  it("chặn từ chối đơn của mình, đơn ngoài phạm vi và đơn đã duyệt", () => {
    expect(evaluateOutOfficeRejection(manager, makeUser("manager", ["MANAGER"]), "PENDING").allowed).toBe(
      false,
    );
    expect(evaluateOutOfficeRejection(lead, staffTeamB, "PENDING").allowed).toBe(false);
    expect(evaluateOutOfficeRejection(manager, directReportOfLead, "PENDING").allowed).toBe(false);
    expect(evaluateOutOfficeRejection(director, staffTeamA, "APPROVED").allowed).toBe(false);
    expect(evaluateOutOfficeRejection(lead, staffTeamA, "APPROVED").allowed).toBe(false);
  });
});

describe("đơn về sớm đã duyệt / Trưởng nhóm hủy đơn", () => {
  const approvedEarly = {
    employee_id: "staff-a",
    status: "APPROVED",
    request_kind: "EARLY_DEPARTURE",
    actual_departure_at: null,
  };

  it("người nộp được hủy/đổi đơn về sớm đã duyệt khi Bảo vệ chưa xác nhận ra", () => {
    expect(canChangeApprovedEarlyDeparture("staff-a", approvedEarly)).toBe(true);
  });

  it("không được đổi khi đã rời công ty, khác loại đơn, khác trạng thái hoặc không phải người nộp", () => {
    expect(
      canChangeApprovedEarlyDeparture("staff-a", { ...approvedEarly, actual_departure_at: new Date() }),
    ).toBe(false);
    expect(canChangeApprovedEarlyDeparture("staff-a", { ...approvedEarly, request_kind: "OUTING" })).toBe(
      false,
    );
    expect(canChangeApprovedEarlyDeparture("staff-a", { ...approvedEarly, status: "PENDING" })).toBe(false);
    expect(canChangeApprovedEarlyDeparture("someone-else", approvedEarly)).toBe(false);
  });

  it("Trưởng nhóm hủy được đơn chưa hoàn tất của thành viên", () => {
    for (const status of ["PENDING", "APPROVED", "RECORDED"]) {
      expect(canTeamLeadCancelOutOffice(lead, staffTeamA, status)).toBe(true);
    }
    expect(canTeamLeadCancelOutOffice(lead, directReportOfLead, "PENDING")).toBe(true);
  });

  it("Trưởng nhóm không hủy đơn đã hoàn tất, đơn ngoài team hoặc đơn của chính mình", () => {
    expect(canTeamLeadCancelOutOffice(lead, staffTeamA, "COMPLETED")).toBe(false);
    expect(canTeamLeadCancelOutOffice(lead, staffTeamB, "PENDING")).toBe(false);
    expect(canTeamLeadCancelOutOffice(lead, lead, "PENDING")).toBe(false);
    expect(canTeamLeadCancelOutOffice(manager, staffTeamB, "PENDING")).toBe(false);
  });
});

describe("tính giờ ra ngoài (ca 07:30–11:40 và 13:15–18:00)", () => {
  it("parseTimeToMinutes đọc HH:MM và từ chối giờ sai", () => {
    expect(parseTimeToMinutes("07:30")).toBe(450);
    expect(parseTimeToMinutes(" 18:00 ")).toBe(1080);
    expect(() => parseTimeToMinutes("7h30")).toThrow();
    expect(() => parseTimeToMinutes("24:00")).toThrow();
    expect(() => parseTimeToMinutes("10:60")).toThrow();
  });

  it("chỉ đếm thời gian nằm trong ca làm việc", () => {
    expect(calculateEstimatedHours("08:00", "10:00")).toBe(2);
    // 11:00–11:40 (40') + 13:15–14:00 (45') = 85' ≈ 1,42 giờ; bỏ giờ nghỉ trưa.
    expect(calculateEstimatedHours("11:00", "14:00")).toBe(1.42);
    expect(calculateEstimatedHours("17:00", "19:00")).toBe(1);
    expect(calculateEstimatedHours("06:00", "07:00")).toBe(0);
  });

  it("giờ kết thúc phải sau giờ bắt đầu", () => {
    expect(() => calculateEstimatedHours("10:00", "10:00")).toThrow("lớn hơn");
  });
});

describe("hiển thị lệch giờ / tăng ca", () => {
  it("formatMinutesVN", () => {
    expect(formatMinutesVN(45)).toBe("45 phút");
    expect(formatMinutesVN(60)).toBe("1 giờ");
    expect(formatMinutesVN(-95)).toBe("1 giờ 35 phút");
  });

  it("describeOvertime đánh dấu khi chạm mức tối đa", () => {
    expect(describeOvertime(0, 60)).toBeNull();
    expect(describeOvertime(null, 60)).toBeNull();
    expect(describeOvertime(45, 60)).toBe("Tăng ca 45 phút");
    expect(describeOvertime(60, 60)).toBe("Tăng ca 1 giờ (tối đa)");
  });

  it("describeDeviation phân biệt trễ / sớm / đúng giờ", () => {
    expect(describeDeviation("Ra", 15)).toEqual({ text: "Ra trễ 15 phút", tone: "late" });
    expect(describeDeviation("Về", -5)).toEqual({ text: "Về sớm 5 phút", tone: "early" });
    expect(describeDeviation("Ra", 0)).toEqual({ text: "Ra đúng giờ", tone: "on-time" });
    expect(describeDeviation("Về", null)).toBeNull();
  });
});

describe("ảnh xác nhận về", () => {
  it("nhận dạng JPEG/PNG theo byte đầu tệp, không theo đuôi file", () => {
    expect(detectReturnPhotoType(Buffer.from([0xff, 0xd8, 0xff, 0xe0]))).toBe("image/jpeg");
    expect(detectReturnPhotoType(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0]))).toBe("image/png");
    expect(detectReturnPhotoType(Buffer.from("GIF89a"))).toBeNull();
    expect(detectReturnPhotoType(Buffer.alloc(0))).toBeNull();
  });

  it("minutesBetweenDates làm tròn theo phút", () => {
    expect(
      minutesBetweenDates(new Date("2026-12-23T10:31:20Z"), new Date("2026-12-23T10:00:00Z")),
    ).toBe(31);
  });

  it("parseWatermarkAnswer đọc giờ Timemark (giờ VN), loại kết quả sai hoặc lệch xa", () => {
    const ref = new Date("2026-12-22T08:40:00Z");
    expect(parseWatermarkAnswer('{"date":"2026-12-22","time":"15:29"}', ref)?.toISOString()).toBe(
      "2026-12-22T08:29:00.000Z",
    );
    expect(parseWatermarkAnswer('```json\n{"date":"2026-12-22","time":"9:05"}\n```', ref)?.toISOString()).toBe(
      "2026-12-22T02:05:00.000Z",
    );
    expect(parseWatermarkAnswer('{"date":null,"time":"15:29"}', ref)).toBeNull();
    expect(parseWatermarkAnswer('{"date":"2026-02-30","time":"15:29"}', ref)).toBeNull();
    expect(parseWatermarkAnswer('{"date":"2026-12-22","time":"25:00"}', ref)).toBeNull();
    expect(parseWatermarkAnswer('{"date":"2026-11-22","time":"15:29"}', ref)).toBeNull();
    expect(parseWatermarkAnswer("không đọc được", ref)).toBeNull();
  });

  it("cảnh báo Kế toán theo thứ tự: thiếu EXIF → chụp trước giờ ra → lệch quá 30 phút", () => {
    expect(getReturnPhotoWarning({ hasTakenAt: false, takenBeforeDeparture: true, gapMinutes: 90 })).toContain(
      "EXIF",
    );
    expect(getReturnPhotoWarning({ hasTakenAt: true, takenBeforeDeparture: true, gapMinutes: 90 })).toContain(
      "sớm hơn giờ Bảo vệ",
    );
    expect(getReturnPhotoWarning({ hasTakenAt: true, takenBeforeDeparture: false, gapMinutes: -45 })).toBe(
      "Giờ chụp lệch 45 phút so với lúc tải ảnh lên.",
    );
    expect(getReturnPhotoWarning({ hasTakenAt: true, takenBeforeDeparture: false, gapMinutes: 30 })).toBeNull();
  });
});
