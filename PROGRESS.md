# PROGRESS

Cập nhật 31/12/2026. Việc đã xong nằm ở HISTORY.md; quy ước code và điều cấm ở CLAUDE.md.

## Đang làm
Các việc dưới đây (trừ IOS-03, NT-03) đã commit trong `e95e18a`; CC-12 trong `4e05ed4` = `origin/main`, chưa rõ đã lên VPS chưa. Cần migration **031, 032** (`deploy.sh` tự chạy).
- LG-01: Bảng lương từng phòng ban ở `/timesheet/payroll`, chỉ Admin (migration **033–036**). Làm xong, **chưa commit**. Lên VPS rồi: Admin nhập mức lương từng phòng, chức vụ, người và hệ số trên trang (không nằm trong migration). Còn: hỏi Kế toán các điểm ở mục Chốt.
- IOS-03: chạy được trên iOS 12.5 và Chrome 66 (trước đó iOS 15 không gửi được đơn, không lọc được; Chrome < 80 chết mọi nút). Sửa xong, **chưa commit**, không có migration. Nên lên VPS sớm. Còn: thử iPhone cũ thật (chụp ảnh chấm công, GPS).
- NT-03: thông báo đẩy giữ 24 giờ thay vì 1 giờ. Sửa xong, **chưa commit**.
- PERF-10: gộp lượt hỏi nền vào `/api/updates`. Còn: thử iPhone iOS 15 thật. Máy có `.next-dev` cũ thì xóa thư mục đó trước khi build (file kiểu của `/api/approval-counts` đã xóa).
- OPS-03: thu nhỏ ảnh Timemark lúc về khi lưu, tự dọn dữ liệu quá hạn mỗi ngày. Sau khi lên VPS: gửi thử một ảnh lúc về, xem `docker compose logs app` không có `[Shrink Photo Error]`, `[Daily Cleanup Error]`.
- OPS-04: giữ ảnh 6/18 tháng, Giữ ảnh khi khiếu nại, xin đồng ý trước khi chụp, xóa lần chấm vẫn giữ ảnh, chặn xóa nhân viên còn dữ liệu chấm công, app tự nhắc đơn. Lên VPS rồi: nhân viên phải bấm **Tôi đồng ý** ở lần gửi ảnh đầu (báo trước cho họ); log 8–9 giờ sáng có `[Reminder] Đã nhắc … đơn`.
- NT-02: Admin bật/tắt, chọn giờ nhắc đơn ở `/admin/reminders` (migration 032). Lên VPS rồi: mở trang này xem có khung vàng báo `REMINDER_HOUR` trống không (đúng là không có).
- CC-10: sửa ba chỗ đếm sai ở Tổng quan. Chưa lên VPS thì **từ 01/01/2027** thẻ cá nhân của nhân viên cộng cả đơn năm 2026.

## Chờ người dùng
### Trả lời: VPS đang chạy bản nào?
Chỉ biết chắc: 27/12 đã cài Docker trên VPS (`/ttv/nghi-phep`, sau Nginx); dữ liệu nạp vào có migration tới 023.
- V1. Commit đang chạy: `git log -1 --oneline`. Chưa rõ các bản từ `9e5e4ba` (28/12) tới `f8f36b9` (31/12) đã lên chưa.
- V2. Migration 024–032 đã chạy chưa: `docker compose exec db psql -U postgres -d quan-ly-nghi-phep -c "SELECT version FROM schema_migrations ORDER BY 1"`. DB dev đã đủ tới 031.
- V3. App cũ trước Docker đã dừng chưa, có đơn nào tạo sau 11:26 ngày 27/12 ở app cũ không?
- V4. Nếu VPS đã có cron gọi `/api/notifications/reminders` thì xóa được: app tự nhắc theo cài đặt ở `/admin/reminders` (NT-02); cron này vẫn nhắc cả khi Admin đã tắt.
- V5. Đã chạy `scripts/backfill-return-photo-time.js` chưa? Tới 27/12 còn 3 ảnh lúc về chưa có giờ chụp.
- V6. Đã cài rclone, `OFFSITE_REMOTE` và chạy `restore-test` chưa? Đã xóa dòng backup cũ trong crontab chưa?
- V7. Log có "Failed to find Server Action" không (xác nhận nguyên nhân VER-01)?
- V8. CI trên GitHub đã chạy đạt chưa? `ci.yml` đã push trong `f8f36b9`.

### Chốt
- BCC-09 (27/12): nghỉ có phép và ngày còn ghi giờ chấm có tính là giờ nghỉ khi xét chuyên cần không? Hiện nghỉ có phép đang tính.
- LG-01: hỏi Kế toán cách tính tiền ăn (đang suy ra 30.000/ngày làm + 20.000/ngày có tăng ca, khớp phiếu 10/2026), lương thử việc, công chuẩn của tháng có lễ, thâm niên.
- Bỏ hẳn chức năng nộp giấy? Dữ liệu 27/12 không còn đơn `WAITING_FOR_DOC`.

### Làm
- Sau khi OPS-03 lên VPS: sao lưu, rồi chạy `scripts/shrink-return-photos.js` (README mục Tự dọn dữ liệu cũ; thử được 15,03 → 1,93 MB).
- Thử máy thật theo `docs/KIEM-THU-DIEN-THOAI.md`; thêm: modal, menu trái, trợ lý, `/reports` trên iPhone cũ (iOS 12.5 tới 15).
- Hạn chế chia sẻ file Google Sheet: ai có link cũng xem được sheet ẩn có lương, CCCD, số tài khoản.
- Báo nhân viên về việc ghi "Dùng app" (HV-01).
- Thử tay, chưa có ghi nhận: VS-01/02 (hủy, đổi đơn về sớm); NT-01 (chuông Trưởng nhóm); HOL-01 (ngày lễ); hủy bản sửa đơn nghỉ đã duyệt rồi in xem đủ chữ ký; tài khoản bị khóa đăng nhập; `/approvals/leave/exceptions` bằng Giám đốc ở 375px; `tunnel` trong Docker.
- Bảo mật vận hành: đổi mật khẩu DB nếu còn yếu; xóa `SESSION_SECRET` không dùng khỏi `.env`.

## Việc sau
- Bảng lương: thêm khoản phụ cấp, khấu trừ khác.
- Theo dõi: lỗi hydration #418 (`/admin/hr` 29/12; 31/12 gặp ở `/`, `/approvals/leave` trên Chrome 66, khoảng 1% lượt mở), React tự vẽ lại, chưa rõ nguyên nhân; tỷ lệ 👎 ở `/admin/ai-monitor`.

## Quyết định đã chốt
- Nền tảng: giữ Next 15.5, chạy từ iOS 12.5 và Chrome 66 (người dùng chốt 31/12: máy đời cũ cũng phải dùng được), không `loading.tsx` (bấm Back nhanh giữ nội dung cũ). `<Suspense>` cần `scripts/patch-react-suspense-loader.cjs`. Font giữ `next/font/google`, máy build phải vào được fonts.googleapis.com.
- Quyền: xét theo `roles`, `role` chỉ để hiển thị. Đơn ra ngoài của Giám đốc chỉ quản lý trực tiếp hoặc Admin xử lý. Toàn bộ phần Bảng công, gồm Bảng lương, chỉ Admin (`canAccessTimesheets`).
- Bảng công: luật ở `docs/LUAT-CHAM-CONG.md`, sửa luật thì sửa cả file này. Số tạm tính chỉ để đối chiếu. Chức vụ khác Bộ phận thì chỉ báo, không tự sửa. Đọc Google Sheet qua link công khai, không dùng khóa Google.
- Số liệu Tổng quan phải bằng danh sách mở ra: đơn nghỉ giao với kỳ thì tính, đủ số ngày của đơn; đơn ra ngoài tính theo ngày đơn. Thẻ cá nhân đếm từ 01/01, không chặn cuối năm.
- Ra ngoài (OT-01): hết giờ 18:00. Về muộn chỉ đếm khi về sau `end_time` và ≤18:00. Tăng ca tính từ 18:00, tối đa `users.overtime_cap_minutes` (60; bảo vệ/lái xe/tạp vụ 180). Công thức ở `lib/out-office/time-deviation.ts`.
- Giờ về: EXIF → Gemini đọc giờ trên ảnh → giờ tải lên; ảnh lệch >30' chỉ cảnh báo. Kế toán nhập lệch >5' phải có lý do. Đọc giờ từ ảnh gốc rồi mới thu nhỏ; không đọc được thì lưu ảnh gốc.
- Giữ dữ liệu: thông báo 3 tháng kể cả chưa đọc, nhật ký AI 90 ngày, số liệu 180 ngày, ảnh chấm theo giờ 6 tháng (ngày thiếu, muộn, sửa giờ, có lần chấm bị xóa: 18 tháng), ảnh lúc về 18 tháng; người trong `photo_holds` thì không xóa. Lý do ở HISTORY OPS-03. Đổi thông báo đồng ý thì tăng `PHOTO_NOTICE_VERSION`. Loại mới: thêm vào `TASKS` (`lib/maintenance/daily-cleanup.ts`), dùng `runInBatches`.
- Thông báo: chuông ghi DB trong action sau commit, Web Push chạy trong `after()`. Sự kiện mới khai báo ở `types.ts`, `recipients.ts`, `templates.ts` rồi gọi `notify()` qua `settleNotifications`. Trưởng nhóm cùng team nhận tin, trừ khi là `manager_id`.
- Trợ lý: chỉ đọc dữ liệu qua `tra_cuu` theo quyền người hỏi, đếm/cộng ở máy chủ (`tong_hop`); nguồn mới thêm vào `SOURCES` (`catalog.ts`); chỉ đọc `docs/faq/`, `docs/HUONG-DAN*`. Cài đặt lưu ở `ai_settings`, API key chỉ ở `.env`.
- Ảnh đại diện: giữ ảnh chuẩn như hiện tại, không thu nhỏ, không chạy `scripts/shrink-avatars.js` (người dùng chốt 31/12).
- Nhắc đơn: giờ và bật/tắt do Admin chỉnh trên web (`reminder_settings`), chưa lưu thì theo `REMINDER_HOUR`. Biến này để trống thì máy đó không bao giờ nhắc; không đặt ở máy dev vì khóa Web Push là khóa thật.
- Tài khoản thật trong DB: không reset, không sửa.
