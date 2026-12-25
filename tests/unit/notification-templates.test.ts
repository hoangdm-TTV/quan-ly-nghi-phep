import { describe, expect, it } from "vitest";
import {
  LEAVE_TEMPLATES,
  OUT_OFFICE_TEMPLATES,
  REMINDER_TEMPLATES,
} from "@/lib/notifications/templates";
import type {
  LeaveEvent,
  LeaveInfo,
  NotificationDetails,
  OutOfficeEvent,
  OutOfficeInfo,
} from "@/lib/notifications/types";
import { makeLeave, makeOutOffice } from "./notification-fixtures";

// Câu chữ viết đầy đủ, không ghép từ code: đổi một chữ trong templates.ts là test đỏ.
type Expected = [type: string, title: string, body: string, url: string];
type Case<Event, Info> = [Event, Partial<Info>, NotificationDetails, Expected];

const LEAVE_URL = "/leave/don-1";
const OUT_URL = "/out-office/don-2";
const DETAIL = "1,5 ngày (Ngày đầu nghỉ buổi chiều), 01/12/2026 – 02/12/2026";
const TIME = "09:00–11:30, 01/12/2026";
const REVISION_BODY = "Đơn đã duyệt trước đó vừa được người nộp cập nhật và cần duyệt lại.";
const late = { request_kind: "LATE_ARRIVAL" };
const early = { request_kind: "EARLY_DEPARTURE" };

const leaveCases: Case<LeaveEvent, LeaveInfo>[] = [
  ["APPROVERS_REVIEW_NEEDED", {}, {}, ["LEAVE_APPROVAL", "Có đơn nghỉ phép cần duyệt", "Một nhân viên vừa gửi đơn nghỉ phép mới.", LEAVE_URL]],
  ["APPROVERS_REVIEW_NEEDED", { status: "APPROVED_BY_LEAD" }, {}, ["LEAVE_APPROVAL", "Đơn nghỉ phép chờ Giám đốc duyệt", "Trưởng phòng đã duyệt cấp 1; đơn nghỉ phép cần Giám đốc duyệt cấp cuối.", LEAVE_URL]],
  ["APPROVERS_REVIEW_NEEDED", { requires_director_approval: true }, {}, ["LEAVE_APPROVAL", "Đơn nghỉ phép cần Giám đốc duyệt", "Đơn cần Giám đốc duyệt theo số ngày nghỉ hoặc tổng ngày nghỉ trong tháng; Giám đốc có thể duyệt trực tiếp.", LEAVE_URL]],
  ["APPROVERS_REVIEW_NEEDED", { requires_director_approval: true, employee_roles: ["DIRECTOR"] }, {}, ["LEAVE_APPROVAL", "Đơn nghỉ phép của Giám đốc cần duyệt", "Vui lòng xử lý đơn được gán trong manager_id; quyết định của bạn hoàn tất luồng duyệt.", LEAVE_URL]],
  ["APPROVERS_REVIEW_NEEDED", { is_revision: true }, {}, ["LEAVE_APPROVAL", "[Đơn cập nhật] Có đơn nghỉ phép cần duyệt", REVISION_BODY, LEAVE_URL]],
  ["APPROVERS_REVIEW_NEEDED", { is_revision: true, status: "APPROVED_BY_LEAD" }, {}, ["LEAVE_APPROVAL", "[Đơn cập nhật] Đơn nghỉ phép chờ Giám đốc duyệt", REVISION_BODY, LEAVE_URL]],
  ["DIRECTORS_NEW_REQUEST", {}, {}, ["LEAVE_CREATED", "Nguyễn Văn A vừa tạo đơn nghỉ phép", DETAIL, LEAVE_URL]],
  ["DIRECTORS_NEW_REQUEST", { duration_days: 1, end_date: "2026-12-01", start_day_part: "MORNING" }, {}, ["LEAVE_CREATED", "Nguyễn Văn A vừa tạo đơn nghỉ phép", "1 ngày (Nghỉ cả ngày), 01/12/2026", LEAVE_URL]],
  ["REQUESTER_WAITING_FOR_DOC", {}, {}, ["LEAVE_STATUS", "Đơn nghỉ phép đã được duyệt", "Nộp giấy đã ký để hoàn tất đơn.", LEAVE_URL]],
  ["REQUESTER_COMPLETED", {}, {}, ["LEAVE_STATUS", "Đơn nghỉ phép đã được duyệt", "Đơn đã được ký duyệt đầy đủ. Mở chi tiết để xem đơn đã ký.", LEAVE_URL]],
  ["REQUESTER_APPROVED_BY_LEAD", {}, {}, ["LEAVE_STATUS", "Đơn nghỉ phép đã qua cấp 1", "Đơn đang chờ Giám đốc duyệt cấp cuối.", LEAVE_URL]],
  ["REQUESTER_REJECTED", {}, {}, ["LEAVE_STATUS", "Đơn nghỉ phép bị từ chối", "Mở chi tiết đơn để xem lý do từ chối.", LEAVE_URL]],
  ["REQUESTER_REVISION_REJECTED", {}, {}, ["LEAVE_STATUS", "Bản cập nhật đơn nghỉ phép bị từ chối", "Đơn được giữ nguyên như bản đã duyệt trước đó. Mở chi tiết để xem lý do.", LEAVE_URL]],
  ["REQUESTER_CANCELLED_BY_ACCOUNTANT", {}, { reason: "nhập sai" }, ["LEAVE_STATUS", "Đơn nghỉ phép đã bị Kế toán huỷ", "Lý do: nhập sai", LEAVE_URL]],
  ["TEAM_LEADS_CREATED", {}, {}, ["LEAVE_TEAM", "Nguyễn Văn A vừa tạo đơn nghỉ phép", DETAIL, LEAVE_URL]],
  ["TEAM_LEADS_UPDATED", {}, {}, ["LEAVE_TEAM", "Nguyễn Văn A vừa cập nhật đơn nghỉ phép", DETAIL, LEAVE_URL]],
  ["TEAM_LEADS_CANCELLED_BY_EMPLOYEE", {}, {}, ["LEAVE_TEAM", "Nguyễn Văn A đã hủy đơn nghỉ phép", DETAIL, "/"]],
  ["TEAM_LEADS_REVISION_CANCELLED", {}, {}, ["LEAVE_TEAM", "Nguyễn Văn A đã hủy bản cập nhật đơn nghỉ phép", `Giữ nguyên đơn đã duyệt: ${DETAIL}`, LEAVE_URL]],
  ["TEAM_LEADS_CANCELLED_BY_ACCOUNTANT", {}, {}, ["LEAVE_TEAM", "Đơn nghỉ phép của Nguyễn Văn A đã bị Kế toán hủy", DETAIL, LEAVE_URL]],
];

const outOfficeCases: Case<OutOfficeEvent, OutOfficeInfo>[] = [
  ["APPROVERS_REVIEW_NEEDED", {}, {}, ["OUT_OFFICE_APPROVAL", "Có đơn ra ngoài cần duyệt", "Có đơn xin ra ngoài mới cần bạn duyệt.", OUT_URL]],
  ["DIRECTORS_NEW_REQUEST", {}, {}, ["OUT_OFFICE_CREATED", "Nguyễn Văn A vừa tạo đơn ra ngoài", TIME, OUT_URL]],
  ["REQUESTER_APPROVED", {}, {}, ["OUT_OFFICE_STATUS", "Đơn ra ngoài đã được duyệt", "Khi bắt đầu ra, hãy xuất trình đơn cho Bảo vệ để ghi nhận giờ thực tế. Kế toán xác nhận khi bạn quay lại.", OUT_URL]],
  ["REQUESTER_APPROVED", early, {}, ["OUT_OFFICE_STATUS", "Đơn về sớm đã được duyệt", "Khi rời công ty, xuất trình đơn cho Bảo vệ xác nhận giờ thực tế.", OUT_URL]],
  ["REQUESTER_COMPLETED", {}, {}, ["OUT_OFFICE_STATUS", "Đơn ra ngoài đã hoàn tất", "Kế toán đã xác nhận bạn quay lại làm việc.", OUT_URL]],
  ["REQUESTER_COMPLETED", early, {}, ["OUT_OFFICE_STATUS", "Đơn về sớm đã hoàn tất", "Bảo vệ đã xác nhận thời điểm bạn rời công ty.", OUT_URL]],
  ["REQUESTER_REJECTED", {}, {}, ["OUT_OFFICE_STATUS", "Đơn ra ngoài bị từ chối", "Mở chi tiết đơn để xem lý do từ chối.", OUT_URL]],
  ["REQUESTER_CANCELLED_BY_ACCOUNTANT", {}, { reason: "nhập sai" }, ["OUT_OFFICE_STATUS", "Đơn ra ngoài đã bị Kế toán huỷ", "Lý do: nhập sai", OUT_URL]],
  ["REQUESTER_CANCELLED_BY_TEAM_LEAD", late, { reason: "nhầm ngày" }, ["OUT_OFFICE_STATUS", "Khai báo đi muộn của bạn đã bị Trưởng nhóm hủy", `${TIME}. Lý do: nhầm ngày`, OUT_URL]],
  ["REQUESTER_CANCELLED_BY_TEAM_LEAD", early, { reason: "nhầm ngày" }, ["OUT_OFFICE_STATUS", "Đơn về sớm của bạn đã bị Trưởng nhóm hủy", `${TIME}. Lý do: nhầm ngày`, OUT_URL]],
  ["OTHERS_CANCELLED_BY_TEAM_LEAD", { actor_name: "Trần B" }, { reason: "nhầm ngày" }, ["OUT_OFFICE_CHANGED", "Trần B đã hủy đơn ra ngoài của Nguyễn Văn A", `${TIME}. Lý do: nhầm ngày`, OUT_URL]],
  ["OTHERS_CANCELLED_BY_TEAM_LEAD", late, { reason: "nhầm ngày" }, ["OUT_OFFICE_CHANGED", "Trưởng nhóm đã hủy khai báo đi muộn của Nguyễn Văn A", `${TIME}. Lý do: nhầm ngày`, OUT_URL]],
  ["OTHERS_EARLY_DEPARTURE_CANCELLED", early, {}, ["OUT_OFFICE_CHANGED", "Nguyễn Văn A đã hủy đơn về sớm", "Đơn về sớm từ 09:00, 01/12/2026 không còn hiệu lực.", OUT_URL]],
  ["OTHERS_EARLY_DEPARTURE_CONVERTED", {}, {}, ["OUT_OFFICE_CHANGED", "Nguyễn Văn A đổi đơn về sớm thành đơn ra ngoài", "Ra ngoài 09:00–11:30, 01/12/2026; đơn về sớm cũ hết hiệu lực, đơn ra ngoài đang chờ duyệt lại.", OUT_URL]],
  ["MANAGER_LATE_ARRIVAL", late, {}, ["OUT_OFFICE_LATE_ARRIVAL", "Nguyễn Văn A khai báo đi muộn", "Giờ đến làm 11:30, ngày 01/12/2026. Chỉ để nắm thông tin, không cần duyệt.", OUT_URL]],
  ["SECURITY_DEPARTURE_NEEDED", {}, {}, ["OUT_OFFICE_DEPARTURE_CONFIRMATION", "Đơn ra ngoài chờ Bảo vệ xác nhận", "Đơn đã được duyệt; vui lòng ghi nhận thời điểm nhân viên thực tế bắt đầu ra ngoài.", OUT_URL]],
  ["ACCOUNTANTS_RETURN_NEEDED", {}, {}, ["OUT_OFFICE_RETURN_CONFIRMATION", "Đơn ra ngoài chờ Kế toán xác nhận đã về", "Bảo vệ đã xác nhận nhân viên bắt đầu ra ngoài; vui lòng xác nhận khi nhân viên quay lại làm việc.", OUT_URL]],
  ["ACCOUNTANTS_RETURN_PHOTO", {}, { warning: null }, ["OUT_OFFICE_RETURN_PHOTO", "Nhân viên đã tải ảnh xác nhận về", "Nguyễn Văn A đã tải ảnh Timemark; đơn ra ngoài đã tự hoàn tất.", OUT_URL]],
  ["ACCOUNTANTS_RETURN_PHOTO", {}, { warning: "ảnh lệch 40 phút" }, ["OUT_OFFICE_RETURN_PHOTO", "Nhân viên đã tải ảnh xác nhận về", "Nguyễn Văn A đã tải ảnh Timemark. Lưu ý: ảnh lệch 40 phút", OUT_URL]],
  ["TEAM_LEADS_CREATED", late, {}, ["OUT_OFFICE_TEAM", "Nguyễn Văn A vừa tạo khai báo đi muộn", TIME, OUT_URL]],
  ["TEAM_LEADS_UPDATED", early, {}, ["OUT_OFFICE_TEAM", "Nguyễn Văn A vừa cập nhật đơn về sớm", TIME, OUT_URL]],
  ["TEAM_LEADS_CANCELLED_BY_EMPLOYEE", {}, {}, ["OUT_OFFICE_TEAM", "Nguyễn Văn A đã hủy đơn ra ngoài", TIME, "/"]],
  ["TEAM_LEADS_REVISION_CANCELLED", {}, {}, ["OUT_OFFICE_TEAM", "Nguyễn Văn A đã hủy bản cập nhật đơn ra ngoài", TIME, OUT_URL]],
  ["TEAM_LEADS_CANCELLED_BY_ACCOUNTANT", {}, {}, ["OUT_OFFICE_TEAM", "Đơn ra ngoài của Nguyễn Văn A đã bị Kế toán hủy", TIME, OUT_URL]],
  ["TEAM_LEADS_CANCELLED_BY_ACCOUNTANT", late, {}, ["OUT_OFFICE_TEAM", "Khai báo đi muộn của Nguyễn Văn A đã bị Kế toán hủy", TIME, OUT_URL]],
];

describe("nội dung thông báo giữ nguyên từng chữ", () => {
  it.each(leaveCases)("LEAVE %s %o", (event, extra, details, [type, title, body, url]) => {
    const template = LEAVE_TEMPLATES[event];
    expect(template.type).toBe(type);
    expect(template.render(makeLeave(extra), details)).toEqual({ title, body, url });
  });

  it.each(outOfficeCases)("OUT_OFFICE %s %o", (event, extra, details, [type, title, body, url]) => {
    const template = OUT_OFFICE_TEMPLATES[event];
    expect(template.type).toBe(type);
    expect(template.render(makeOutOffice(extra), details)).toEqual({ title, body, url });
  });

  it("mọi sự kiện đều có ca kiểm tra", () => {
    const covered = (cases: Array<[string, ...unknown[]]>) =>
      Array.from(new Set(cases.map(([event]) => event))).sort();
    expect(covered(leaveCases)).toEqual(Object.keys(LEAVE_TEMPLATES).sort());
    expect(covered(outOfficeCases)).toEqual(Object.keys(OUT_OFFICE_TEMPLATES).sort());
  });
});

describe("lý do hủy", () => {
  const reason = "x".repeat(300);
  it("cắt cả nội dung còn 200 ký tự", () => {
    const accountant = LEAVE_TEMPLATES.REQUESTER_CANCELLED_BY_ACCOUNTANT;
    expect(accountant.render(makeLeave(), { reason }).body).toBe(`Lý do: ${reason}`.slice(0, 200));
    const teamLead = OUT_OFFICE_TEMPLATES.REQUESTER_CANCELLED_BY_TEAM_LEAD;
    expect(teamLead.render(makeOutOffice(), { reason }).body).toBe(
      `${TIME}. Lý do: ${reason}`.slice(0, 200),
    );
  });

  it("thiếu lý do thì báo lỗi, không gửi chữ undefined", () => {
    expect(() =>
      LEAVE_TEMPLATES.REQUESTER_CANCELLED_BY_ACCOUNTANT.render(makeLeave(), {}),
    ).toThrow("thiếu lý do");
  });
});

it("nội dung cron nhắc đơn chờ hơn 24 giờ", () => {
  const leaveTitle = "Đơn nghỉ phép đang chờ xử lý";
  expect(REMINDER_TEMPLATES.leaveApproval("don-1", "PENDING")).toEqual({
    title: leaveTitle,
    body: "Đơn nghỉ phép đang chờ duyệt hơn 24 giờ.",
    url: LEAVE_URL,
  });
  expect(REMINDER_TEMPLATES.leaveApproval("don-1", "APPROVED_BY_LEAD")).toEqual({
    title: leaveTitle,
    body: "Đơn đã chờ Giám đốc duyệt hơn 24 giờ.",
    url: LEAVE_URL,
  });
  expect(REMINDER_TEMPLATES.outOfficeApproval("don-2")).toEqual({
    title: "Đơn ra ngoài đang chờ xử lý",
    body: "Đơn xin ra ngoài đang chờ duyệt hơn 24 giờ.",
    url: OUT_URL,
  });
  expect(REMINDER_TEMPLATES.returnConfirmation("don-2")).toEqual({
    title: "Đơn ra ngoài chờ xác nhận đã về",
    body: "Đơn đã được duyệt và đang chờ xác nhận nhân viên quay lại hơn 24 giờ.",
    url: OUT_URL,
  });
});
