# PROGRESS

## Đang làm
- CC-01/CC-02 Clean code theo đợt (skill `clean-code-architecture`). Đợt 1–3 xong, chờ Đợt 4 (hội thoại mới).

## Việc tiếp theo
- Restart dev/production server để `bodySizeLimit: 6mb` có hiệu lực.
- Thử trên môi trường test: đăng nhập tài khoản bị khoá (S1), route `/api/notifications/reminders` (S3).
- Đợt 4+: tách `lib/` (lõi duyệt/từ chối/huỷ dùng chung, `leave/actions.ts`, `dashboard/queries.ts`, `push.ts`); gom validation vào `lib/validation/`.

## Quyết định đã chốt
- Làm theo đợt, mỗi đợt một hội thoại; mỗi đợt chạy `npx tsc --noEmit` + `scripts/ui-check.mjs` (375/768/1440).
- Login: kiểm tra mật khẩu trước rồi mới báo tài khoản khoá/nghỉ việc.
- Upload giấy đã bỏ với đơn mới (đơn ký điện tử → COMPLETED); chỉ còn cho đơn cũ, tối đa 5MB.
- Nhắc duyệt dùng `manager_id` giống workflow và `push.ts`.
- Quyền xem đơn ra ngoài dùng chung `getOutOfficeViewAccess` (trang chi tiết + trang in).
- Kiểm tra id dạng uuid bằng `lib/validation/uuid.ts` (`isUuid`).

## Vấn đề còn treo
- Trang chi tiết đơn nghỉ: dòng "Quy trình duyệt" hơi chật trên mobile.
- `buildUserDataScope` (lib/auth/data-scope.ts) không còn ai dùng.
- Có thể xoá hẳn chức năng upload giấy (`uploadLeaveDocumentAction`, `leave-document-form/dialog`) sau khi xác nhận không còn đơn `WAITING_FOR_DOC`.
- Migrations có 2 file `006_*`, thiếu `008` (chỉ ghi chú, không đổi tên file cũ).
- Đợt 2–3 chưa chạy `ui-check` (thiếu `UI_SESSION_ID`): kiểm tra trang chủ dashboard, admin/hr, holidays (thêm/xoá), approvals/* (4 trang), leave, dashboard/details, modal xác nhận gửi đơn, bộ lọc kỳ báo cáo.
- Modal mới: Esc giờ đóng được cả 4 dialog (trước chỉ một số); holiday-form không đóng khi bấm nền.
- DB-01: kiểm tra giao diện trang tổng quan Bảo vệ/Kế toán (banner + danh sách đơn chờ xác nhận) ở 375/768/1440.
- Nhiều thay đổi chưa commit (gồm cả thay đổi có sẵn từ trước UI-01).
