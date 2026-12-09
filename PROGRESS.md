# PROGRESS

## Đang làm
- CC-01/CC-02 Clean code theo đợt (skill `clean-code-architecture`). Đợt 1–3 xong, chờ Đợt 4 (hội thoại mới).
- AI-02: code xong thống kê theo quyền + FAQ theo role; chờ test widget.

## Việc tiếp theo
- HOL-01: test thêm/sửa/thêm trùng ngày lễ trên production (sau deploy).
- OO-TIME: chạy ui-check trang chi tiết đơn ra ngoài và `/dashboard/details?type=out-office&actual=1` (375/768/1440).
- Restart production server (`bodySizeLimit: 6mb`, `.env` AI mới); test widget AI với 7 role, nhất là STAFF/TEAM_LEAD/DIRECTOR hỏi "tuần này bao nhiêu người nghỉ".
- Thử trên môi trường test: đăng nhập tài khoản bị khoá (S1), route `/api/notifications/reminders` (S3).
- NT-01: test thông báo Trưởng nhóm (STAFF + TEAM_LEAD cùng team): tạo/sửa/huỷ đơn nghỉ phép và ra ngoài, xem chuông TEAM_LEAD.
- Đợt 4+: tách `lib/` (lõi duyệt/từ chối/huỷ dùng chung, `leave/actions.ts`, `dashboard/queries.ts`, `push.ts`); gom validation vào `lib/validation/`.

## Quyết định đã chốt
- OO-TIME: Kế toán chốt = giờ Kế toán xác nhận về − giờ Bảo vệ xác nhận ra; lệch ra/về so với start/end_time chỉ để nhắc nhở; thống kê về trễ ở dashboard giữ nguyên.
- Làm theo đợt, mỗi đợt một hội thoại; mỗi đợt chạy `npx tsc --noEmit` + `scripts/ui-check.mjs` (375/768/1440).
- Ô mật khẩu dùng `components/ui/password-input.tsx` (có nút hiện/ẩn).
- Thêm/sửa ngày lễ trả về `success` và tự đóng modal, không `redirect`; trùng (23505) báo "Ngày lễ này đã tồn tại".
- Upload giấy đã bỏ với đơn mới (đơn ký điện tử → COMPLETED); chỉ còn cho đơn cũ, tối đa 5MB.
- Nhắc duyệt dùng `manager_id` giống workflow và `push.ts`.
- Quyền xem đơn ra ngoài dùng chung `getOutOfficeViewAccess` (trang chi tiết + trang in).
- Kiểm tra id dạng uuid bằng `lib/validation/uuid.ts` (`isUuid`).
- AI: model chính `gemini-3.5-flash` + chuỗi dự phòng `AI_FALLBACK_MODELS`, mỗi model 20s, cả chuỗi 55s.
- Knowledge base AI = `docs/HUONG-DAN-SU-DUNG.md` + `docs/faq/<role>.md` (định dạng `**H:**`/`**Đ:**`, tiêu đề ghi tên role); tìm kiếm chỉ lấy FAQ đúng role người hỏi.
- AI thống kê: `lib/assistant/scope-stats.ts` dùng `buildReportDataScope`; kỳ hôm nay/tuần (T2–CN)/tháng; liệt kê ≤30 tên; STAFF/SECURITY/chưa gán team-phòng ban → không có số liệu tổng hợp.
- NT-01: TEAM_LEAD cùng `team_id` nhận thông báo khi thành viên tạo/sửa/huỷ đơn nghỉ phép & ra ngoài (`notifyTeamLeadsOf*` trong `push.ts`, type `LEAVE_TEAM`/`OUT_OFFICE_TEAM`); tạo/sửa bỏ qua nếu TEAM_LEAD là `manager_id`; nhân viên huỷ đơn chờ duyệt → lấy dữ liệu trước khi xoá, link về `/`.

## Vấn đề còn treo
- PW-EYE chưa kiểm tra giao diện ở 375/768/1440.
- Trang chi tiết đơn nghỉ: dòng "Quy trình duyệt" hơi chật trên mobile.
- `buildUserDataScope` (lib/auth/data-scope.ts) không còn ai dùng.
- Có thể xoá hẳn chức năng upload giấy (`uploadLeaveDocumentAction`, `leave-document-form/dialog`) sau khi xác nhận không còn đơn `WAITING_FOR_DOC`.
- Migrations có 2 file `006_*`, thiếu `008` (chỉ ghi chú, không đổi tên file cũ).
- Đợt 2–3 chưa chạy `ui-check` (thiếu `UI_SESSION_ID`): kiểm tra trang chủ dashboard, admin/hr, holidays (thêm/xoá), approvals/* (4 trang), leave, dashboard/details, modal xác nhận gửi đơn, bộ lọc kỳ báo cáo.
- Modal mới: Esc giờ đóng được cả 4 dialog (trước chỉ một số); holiday-form không đóng khi bấm nền.
- DB-01: kiểm tra giao diện trang tổng quan Bảo vệ/Kế toán (banner + danh sách đơn chờ xác nhận) ở 375/768/1440.
- Nhiều thay đổi chưa commit (gồm cả thay đổi có sẵn từ trước UI-01).
- HUONG-DAN mục A4 chưa nhắc chữ ký mẫu (FAQ đã có).
- Dự án chưa có cấu hình ESLint (`next lint` hỏi cấu hình) → chưa lint được.
