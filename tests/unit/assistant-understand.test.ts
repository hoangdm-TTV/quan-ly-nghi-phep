import { describe, expect, it } from "vitest";
import { aggregate, type Row } from "@/lib/assistant/catalog";
import { findDirectFaqAnswer, findRelevantChunks, buildDocumentContext } from "@/lib/assistant/knowledge-base";
import { describeLeaves, describeOutOffice, formatMinutes, namedPeople, ranking } from "@/lib/assistant/period-digest";
import { questionNotes } from "@/lib/assistant/system-prompt";
import { asksAboutApprover, detectPeriods, mentionsSelf, normalizeQuestion } from "@/lib/assistant/understand";

const TODAY = "2026-12-29";

describe("hiểu câu hỏi viết tắt, nối tiếp", () => {
  it("mở rộng viết tắt", () => {
    expect(normalizeQuestion("duyệt xong r có hủy đc k")).toBe("duyet xong roi co huy duoc khong");
    expect(normalizeQuestion("quên mk")).toBe("quen mat khau");
  });

  it.each([
    ["Hôm nay ai nghỉ?", ["hom_nay"]],
    ["tuần rồi ai ra ngoài nhiều nhất", ["tuan_truoc"]],
    ["mấy hôm tới có ai xin nghỉ ko", ["sap_toi"]],
    ["mai tôi nghỉ đc ko", ["ngay_mai"]],
    ["tháng này so với tháng trước", ["thang_nay", "thang_truoc"]],
    ["chị Mai nghỉ mấy ngày", []],
    ["ngày 24/12 ai ra ngoài", [{ from: "2026-12-24", to: "2026-12-24" }]],
    ["từ 5/12 đến 10/12 ai nghỉ", [{ from: "2026-12-05", to: "2026-12-10" }]],
    ["tháng 11 ai nghỉ", [{ from: "2026-11-01", to: "2026-11-30" }]],
    ["tháng 2/2028 ai nghỉ", [{ from: "2028-02-01", to: "2028-02-29" }]],
    ["xin nghỉ 1/2 ngày thế nào", []],
    ["ngày 31/2", []],
  ])("nhận ra kỳ trong '%s'", (question, expected) => {
    expect(detectPeriods(question, TODAY)).toEqual(expected);
  });

  it("câu nối tiếp ngắn dùng lại kỳ của câu trước, câu dài thì không", () => {
    expect(detectPeriods("còn ai nữa", TODAY, "tháng này ai tăng ca nhiều nhất")).toEqual(["thang_nay"]);
    expect(detectPeriods("cho tôi hỏi cách đổi chữ ký mẫu trong ứng dụng này với", TODAY, "tháng này ai tăng ca")).toEqual([]);
  });

  it("nhận ra câu hỏi về người duyệt và về bản thân", () => {
    for (const question of ["tôi muốn xin về sớm có cần ai duyệt k", "quản lý tôi là ai", "đơn gửi cho ai duyệt"]) expect(asksAboutApprover(question)).toBe(true);
    for (const question of ["đơn đã duyệt có sửa được không", "lưu chữ ký ở đâu"]) expect(asksAboutApprover(question)).toBe(false);
    expect(mentionsSelf("đơn của t đâu")).toBe(true);
    expect(mentionsSelf("hôm nay ai nghỉ")).toBe(false);
  });
});

describe("tài liệu cho trợ lý", () => {
  it("không bao giờ tra tài liệu kỹ thuật nội bộ trong docs/", async () => {
    const chunks = await findRelevantChunks("mật khẩu seed 123456 lỗ hổng brute-force Server Action prototype", ["ADMIN"]);
    expect(chunks.every(({ chunk }) => /^docs\/(faq\/|HUONG-DAN)/.test(chunk.source))).toBe(true);
  });

  it("câu viết tắt vẫn ra đúng hướng dẫn, kể cả vai trò không phải nhân viên", async () => {
    expect(await buildDocumentContext("thêm chữ kí ở đâu", ["DIRECTOR"])).toContain("Lưu chữ ký mẫu");
    expect(await buildDocumentContext("ko đọc được tg trên ảnh timemark thì sao", ["STAFF"])).toContain("giờ bạn tải ảnh lên");
  });

  it("câu nối tiếp dùng chủ đề của câu trước", async () => {
    expect(await buildDocumentContext("duyệt xong rồi cơ", ["STAFF"], "khi tôi hủy đơn về sớm có cần ai duyệt k")).toContain("Thay đổi kế hoạch về sớm");
  });

  it("FAQ trả thẳng: hiểu viết tắt, nhưng hỏi ai duyệt thì nhường AI nêu tên cụ thể", async () => {
    expect((await findDirectFaqAnswer("quên mk thì làm sao", ["STAFF"]))?.answer).toContain("Admin");
    expect(await findDirectFaqAnswer("đơn về sớm ai duyệt", ["STAFF"])).toBeNull();
  });
});

const out = (nhan_vien: string, loai: string, extra: Row = {}): Row => ({ nhan_vien, phong_ban: "IT", loai, ngay: "24/12/2026", phut_tang_ca: 0, ve_muon: false, trang_thai: "Đã hoàn tất", ...extra });

describe("số liệu tra sẵn theo kỳ", () => {
  it("đổi phút sang giờ và xếp hạng giữ người đồng hạng", () => {
    expect([formatMinutes(625), formatMinutes(120), formatMinutes(45), formatMinutes(0)]).toEqual(["10 giờ 25 phút", "2 giờ", "45 phút", "0 phút"]);
    const rows = ["A", "A", "B", "B", "C"].map((name) => out(name, "Ra ngoài"));
    expect(ranking(rows, "nhan_vien", { of: () => 1, format: (n) => `${n} lượt` })).toBe("hạng 1: A 2 lượt; hạng 1: B 2 lượt; hạng 3: C 1 lượt");
  });

  it("đếm riêng từng loại đơn; người chỉ xem đơn của mình thì không có tên/xếp hạng", () => {
    const rows = [out("A", "Ra ngoài", { phut_tang_ca: 65 }), out("A", "Đi muộn"), out("B", "Ra ngoài", { ve_muon: true })];
    const wide = describeOutOffice(rows, true).join("\n");
    expect(wide).toContain("Ra ngoài: 2 lượt, 2 người");
    expect(wide).toContain("Đi muộn: 1 lượt");
    expect(wide).toContain("Về sớm: không có");
    expect(wide).toContain("hạng 1: A 1 giờ 5 phút");
    expect(describeOutOffice([rows[0]], false).join("\n")).not.toContain("Xếp theo người");
    expect(describeLeaves([], true)).toEqual(["- Nghỉ phép: không có đơn nào."]);
  });

  it("nhận ra người được nêu tên; chỉ một chữ thì không đoán", () => {
    const rows = [out("Nguyễn Viết Long", "Ra ngoài"), out("Trần Hải Long", "Ra ngoài")];
    expect(namedPeople("Nguyễn Viết Long tháng này ra ngoài mấy lần", rows)).toEqual(["Nguyễn Viết Long"]);
    expect(namedPeople("anh hải long tháng này đi muộn ko", rows)).toEqual(["Trần Hải Long"]);
    expect(namedPeople("Long tháng này ra ngoài mấy lần", rows)).toEqual([]);
  });

  it("nhắc rõ khi nhân viên hỏi về người khác, không nhắc người có phạm vi rộng", () => {
    const context = { hasDigest: false, hasApprovers: true };
    expect(questionNotes("hôm nay công ty ai nghỉ", { ...context, wideScope: false }).join()).toContain("CHỈ xem được đơn của chính mình");
    expect(questionNotes("hôm nay công ty ai nghỉ", { ...context, wideScope: true })).toEqual([]);
  });
});

describe("tổng hợp phía máy chủ", () => {
  const rows: Row[] = [
    { nhan_vien: "A", phong_ban: "IT", so_ngay: 1 }, { nhan_vien: "B", phong_ban: "IT", so_ngay: 1 },
    { nhan_vien: "C", phong_ban: "HR", so_ngay: 5 },
  ];

  it("xếp theo tổng mà quên khai báo cộng → tự cộng, thứ tự đúng", () => {
    const result = aggregate(rows, { nhom_theo: ["phong_ban"], sap_xep: { truong: "tong_so_ngay", giam_dan: true } });
    expect(result.nhom).toEqual([expect.objectContaining({ phong_ban: "HR", tong_so_ngay: 5 }), expect.objectContaining({ phong_ban: "IT", tong_so_ngay: 2 })]);
  });

  it("top N giữ cả người đồng hạng; trường xếp không có thì báo lỗi", () => {
    const result = aggregate([...rows.slice(0, 2)], { nhom_theo: ["nhan_vien"], sap_xep: { truong: "so_dong" }, gioi_han: 1 });
    expect(result.nhom).toHaveLength(2);
    expect(aggregate(rows, { nhom_theo: ["phong_ban"], sap_xep: { truong: "bay_ba" } })).toHaveProperty("_loi");
  });

  it("nhiều loại đơn trong kết quả → kèm số riêng từng loại", () => {
    expect(aggregate([out("A", "Ra ngoài"), out("A", "Đi muộn")], { chi_dem: true })).toMatchObject({ tong_so_dong: 2, so_dong_theo_loai: { "Ra ngoài": 1, "Đi muộn": 1 } });
  });
});
