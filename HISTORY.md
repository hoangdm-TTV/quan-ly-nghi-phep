# HISTORY

- 2026-12-06 UI-01: Rà soát responsive mobile; sửa 6 file (thẻ mobile cho "Đơn của tôi" và "Ngoại lệ đang mở", lưới 1 cột <420px ở out-office-form/employees, header, link "Xem danh sách"); không trang nào tràn ngang.
- 2026-12-06 CC-01: Rà soát clean code toàn bộ code (app/, components/, lib/) bằng 3 agent; chốt làm theo đợt.
- 2026-12-06 CC-01: Đợt 1 – sửa bảo mật S1–S5 (thứ tự kiểm tra lúc login, bodySizeLimit 6mb, nhắc duyệt theo manager_id, quyền trang in out-office, kiểm tra uuid + dọn session); xoá 20 import thừa, 8 hàm chết, out-office/routing.ts.
- 2026-12-06 CC-02: Đợt 2 – gộp approval-actions leave/out-office vào components/requests/approval-actions.tsx; tạo components/shared/simple-pagination.tsx thay 8 chỗ phân trang tự viết (PaginationControls cần total nên không dùng).
- 2026-12-06 CC-02: Đợt 3 – tách dashboard page.tsx (1009→344, components/dashboard/home/), hr-admin-panel (769→197, components/admin/hr/); shared/modal.tsx cho 4 dialog; shared/period-fields.tsx + lib/dashboard/period-range.ts cho 2 bộ lọc; queue-page-header/queue-empty-state cho 4 trang hàng đợi.
- 2026-12-06 DB-01: Trang tổng quan hiện đơn chờ xác nhận ra/về cho Bảo vệ, Kế toán (approval-notice/queue nhận thêm departure/return); sửa đếm đơn chờ Bảo vệ thiếu lọc request_kind.
- 2026-12-07 AI-01: Trợ lý AI lỗi do model gemini-4-hydrogen quá tải (503) → đổi gemini-3.5-flash + chuỗi dự phòng; sửa route.ts + widget.
- 2026-12-07 FAQ-01: Sửa HUONG-DAN (Bảo vệ được tạo đơn, chuyển ngày lễ/nhân sự về C6 Admin); tạo docs/faq 7 file, 531 câu.
- 2026-12-07 AI-02: Trợ lý AI trả lời thống kê theo quyền (lib/assistant/scope-stats.ts: hôm nay/tuần/tháng, ≤30 tên, theo buildReportDataScope); knowledge base lọc FAQ theo role (loại FAQ role khác, cộng điểm FAQ đúng role).
- 2026-12-09 LOGIN: Quyết định: kiểm tra mật khẩu trước rồi mới báo tài khoản khoá/nghỉ việc.
- 2026-12-10 OT-01: Tăng ca sau 18:00 cho đơn ra ngoài: users.overtime_cap_minutes (migration 013; 180' bảo vệ/lái xe/tạp vụ, còn lại 60'); về muộn chỉ đếm khi trễ và ≤18:00; giờ về = EXIF ảnh hợp lệ hoặc giờ Kế toán nhập (lệch >5' bắt buộc lý do); cảnh báo ảnh lệch >30'; ô tăng ca + lọc overtime=1; CSV thêm 3 cột; FAQ/hướng dẫn cập nhật.
- 2026-12-10 OT-01: Sửa đếm "đã xác nhận về" và danh sách actual=1: chỉ đơn OUTING hoàn tất có giờ về (trước lẫn đơn về sớm).
- 2026-12-10 OO-TIME: Quyết định cũ "thống kê về trễ ở dashboard giữ nguyên" được thay bằng quy tắc OT-01 (về sau 18:00 không tính về muộn).
- 2026-12-10 DEC: Chuyển khỏi PROGRESS các quyết định đã ổn định: ô mật khẩu dùng password-input.tsx; ngày lễ trả success + báo trùng 23505; bỏ upload giấy với đơn mới (đơn cũ ≤5MB); nhắc duyệt dùng manager_id; quyền xem đơn ra ngoài dùng getOutOfficeViewAccess; kiểm tra uuid bằng lib/validation/uuid.ts.
