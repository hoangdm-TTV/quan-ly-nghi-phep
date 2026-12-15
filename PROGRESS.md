# PROGRESS

## Đang làm
- OT-01 Tăng ca sau 18:00: code xong, chờ kiểm tra giao diện và commit.
- CC-01/CC-02 Clean code theo đợt (skill `clean-code-architecture`). Đợt 1–3 xong, chờ Đợt 4 (hội thoại mới).
- AI-02 + AI-03A/C (trợ lý có danh sách ra ngoài/đi muộn/về sớm, top tháng, markdown đậm/gạch đầu dòng; gợi ý theo vai trò `lib/assistant/suggestions.ts`; lịch sử chat sessionStorage theo userId + nút Cuộc trò chuyện mới): code xong, tsc OK; chờ test widget với Admin/Trưởng nhóm/Nhân viên (F5 giữ lịch sử, header 375px) + ui-check; AI-03 chưa commit (không commit `tsconfig.tsbuildinfo`).
- BC-01 trang `/reports` (nghỉ phép; ra ngoài/đi muộn/về sớm theo ngày-tuần-tháng, team, người): code xong, chờ ui-check 375/768/1440 + thử tài khoản Trưởng nhóm; chưa commit.

## Việc tiếp theo
- OT-02: chạy `migrations/013_overtime_cap.sql` trên production (nếu chưa), kiểm tra danh sách 180'; ui-check 375/768/1440: trang chi tiết đơn ra ngoài, `/dashboard/details?type=out-office&actual=1&overtime=1`, ô tăng ca trên Tổng quan (mobile 3 cột → ô thứ 4 xuống dòng), form nhân sự; commit.
- HOL-01: test thêm/sửa/thêm trùng ngày lễ trên production (sau deploy).
- Restart production server (`bodySizeLimit: 6mb`, `.env` AI mới); test widget AI với 7 role.
- Thử trên môi trường test: đăng nhập tài khoản bị khoá (S1), route `/api/notifications/reminders` (S3).
- NT-01: test thông báo Trưởng nhóm (STAFF + TEAM_LEAD cùng team), xem chuông TEAM_LEAD.
- Đợt 4+: tách `lib/` (lõi duyệt/từ chối/huỷ, `leave/actions.ts`, `dashboard/queries.ts`, `push.ts`); gom validation vào `lib/validation/`.
- BC-02: xuất Excel trang `/reports` (thư viện `xlsx` có sẵn).
- AI-03B (hội thoại mới): function calling để AI tự truy vấn kỳ/người/phòng bất kỳ, giữ lọc `buildReportDataScope`.

## Quyết định đã chốt
- OT-01: hết giờ hành chính 18:00. Về muộn chỉ đếm khi về sau `end_time` và ≤18:00; về sau 18:00 chỉ ghi trong đơn. Tăng ca (chỉ đơn OUTING) = max(18:00, giờ ra) → giờ về, tối đa `users.overtime_cap_minutes` (60; 180 bảo vệ/lái xe/tạp vụ, HR sửa trong form nhân sự).
- OT-01 giờ về: ảnh Timemark → giờ chụp EXIF hợp lệ, không thì giờ tải (đơn tự hoàn tất); Kế toán xác nhận (cả sau 18:00) → giờ nhập, lệch giờ bấm >5' bắt buộc lý do (lưu approval_history). Ảnh thiếu EXIF/lệch >30' → chỉ cảnh báo, không sửa giờ.
- Công thức giờ về/trễ/tăng ca gom ở `lib/out-office/time-deviation.ts` (cần JOIN users AS `u`).
- OO-TIME: Kế toán chốt thời gian thực tế = giờ về − giờ Bảo vệ xác nhận ra; lệch ra/về so với đăng ký chỉ để nhắc nhở.
- Làm theo đợt, mỗi đợt một hội thoại; mỗi đợt chạy `npx tsc --noEmit` + `scripts/ui-check.mjs` (375/768/1440).
- AI: model chính `gemini-3.5-flash` + `AI_FALLBACK_MODELS`, mỗi model 20s, cả chuỗi 55s; knowledge base = `docs/HUONG-DAN-SU-DUNG.md` + `docs/faq/<role>.md`, chỉ lấy FAQ đúng role. Trả lời markdown tối giản (đậm, gạch đầu dòng); danh sách gửi AI ≤30 dòng, lý do ≤80 ký tự.
- AI thống kê: `lib/assistant/scope-stats.ts` dùng `buildReportDataScope`; STAFF/SECURITY/chưa gán team-phòng ban → không có số liệu tổng hợp.
- NT-01: TEAM_LEAD cùng `team_id` nhận thông báo tạo/sửa/huỷ đơn (`notifyTeamLeadsOf*`, type `LEAVE_TEAM`/`OUT_OFFICE_TEAM`); bỏ qua nếu TEAM_LEAD là `manager_id`.

## Vấn đề còn treo
- PW-EYE chưa kiểm tra giao diện ở 375/768/1440.
- Trang chi tiết đơn nghỉ: dòng "Quy trình duyệt" hơi chật trên mobile.
- `buildUserDataScope` (lib/auth/data-scope.ts) không còn ai dùng.
- Có thể xoá hẳn chức năng upload giấy sau khi xác nhận không còn đơn `WAITING_FOR_DOC`.
- Migrations có 2 file `006_*`, thiếu `008` (chỉ ghi chú, không đổi tên file cũ).
- Đợt 2–3 chưa chạy `ui-check` (thiếu `UI_SESSION_ID`).
- DB-01: kiểm tra giao diện tổng quan Bảo vệ/Kế toán ở 375/768/1440.
- Nhiều thay đổi chưa commit (gồm cả OT-01 và thay đổi có sẵn từ trước UI-01).
- Dự án chưa có cấu hình ESLint → chưa lint được.
- Modal: holiday-form không đóng khi bấm nền (Esc đã đóng được cả 4 dialog).
- HUONG-DAN mục A4 chưa nhắc chữ ký mẫu (FAQ đã có).
