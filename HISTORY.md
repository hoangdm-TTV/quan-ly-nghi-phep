# HISTORY

- 2026-12-06 UI-01: Rà soát responsive mobile; sửa 6 file (thẻ mobile cho "Đơn của tôi" và "Ngoại lệ đang mở", lưới 1 cột <420px ở out-office-form/employees, header, link "Xem danh sách"); không trang nào tràn ngang.
- 2026-12-06 CC-01: Rà soát clean code toàn bộ code (app/, components/, lib/) bằng 3 agent; chốt làm theo đợt.
- 2026-12-06 CC-01: Đợt 1 – sửa bảo mật S1–S5 (thứ tự kiểm tra lúc login, bodySizeLimit 6mb, nhắc duyệt theo manager_id, quyền trang in out-office, kiểm tra uuid + dọn session); xoá 20 import thừa, 8 hàm chết, out-office/routing.ts.
- 2026-12-06 CC-02: Đợt 2 – gộp approval-actions leave/out-office vào components/requests/approval-actions.tsx; tạo components/shared/simple-pagination.tsx thay 8 chỗ phân trang tự viết (PaginationControls cần total nên không dùng).
- 2026-12-06 CC-02: Đợt 3 – tách dashboard page.tsx (1009→344, components/dashboard/home/), hr-admin-panel (769→197, components/admin/hr/); shared/modal.tsx cho 4 dialog; shared/period-fields.tsx + lib/dashboard/period-range.ts cho 2 bộ lọc; queue-page-header/queue-empty-state cho 4 trang hàng đợi.
- 2026-12-06 DB-01: Trang tổng quan hiện đơn chờ xác nhận ra/về cho Bảo vệ, Kế toán (approval-notice/queue nhận thêm departure/return); sửa đếm đơn chờ Bảo vệ thiếu lọc request_kind.
