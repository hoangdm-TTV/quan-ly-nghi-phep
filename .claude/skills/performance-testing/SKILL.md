---
name: performance-testing
description: Kiểm tra lỗi, responsive và hiệu năng cho web Quản lý nghỉ phép trước khi báo xong hoặc commit. Dùng sau mỗi lần sửa code, hoặc khi người dùng nói "test", "kiểm tra", "chạy thử", "tối ưu tốc độ", "chậm", "hiệu năng".
---

# Performance & Testing – Quản lý nghỉ phép

Dự án **chưa có** jest/playwright/eslint config. Không tự cài thêm – dùng các bước dưới. Muốn bổ sung bộ test thì đề xuất và chờ duyệt.

## 1. Kiểm tra bắt buộc sau khi sửa code
```bash
npx tsc --noEmit          # phải exit 0
npm run build             # trước khi commit/triển khai (lâu hơn; bắt lỗi server/client component)
```
Không chạy `npm run lint` (chưa có cấu hình ESLint → lệnh hỏi tương tác).

## 2. Kiểm tra responsive (khi đụng giao diện)
1. Chạy dev server ở cổng riêng (nền): `npx next dev -p 3123`.
2. Trang cần đăng nhập: xin người dùng giá trị cookie `app_session_id` (F12 → Application → Cookies). **Không** tự chèn session vào DB, không lưu cookie vào file trong repo.
3. Chạy:
   ```bash
   MSYS_NO_PATHCONV=1 UI_BASE_URL=http://localhost:3123 UI_SESSION_ID=<cookie> \
     node scripts/ui-check.mjs --widths=375,768,1440 / /leave /out-office /holidays
   ```
   - Exit 1 + dòng `TRÀN` = có phần tử tràn ngang → sửa theo skill `ui-ux-responsive`.
   - Ảnh lưu ở thư mục tạm (`%TEMP%/ui-check`), đổi bằng `--out=`.
4. **Mở và xem ảnh** các trang đã sửa (chữ bị cắt, đè nút, xuống dòng xấu không đo được bằng số).

Danh sách trang chính: `/`, `/dashboard/details`, `/leave`, `/leave/new`, `/out-office`, `/out-office/new`, `/approvals/leave`, `/approvals/out-office`, `/approvals/out-office/departures`, `/approvals/out-office/returns`, `/employees`, `/holidays`, `/profile`, `/admin/hr`, `/login`.

## 3. Hiệu năng – điểm cần để ý
- `components/dashboard/dashboard-shell.tsx` gọi `router.refresh()` mỗi 10 giây khi tab hiển thị → mọi server component trong layout chạy lại query. Giữ query của layout/page nhẹ; tránh thêm query nặng vào layout.
- SQL: luôn có `LIMIT`/phân trang (dùng `lib/pagination.ts`, mặc định 20 dòng), lọc theo phạm vi dữ liệu ở SQL chứ không lọc trong JS; tránh N+1 (gom bằng JOIN/`ANY($1)`).
- Ảnh dùng `next/image`; component nặng chỉ dùng ở client (ký tên, trợ lý AI) cân nhắc `next/dynamic`.
- Đo nhanh: thời gian phản hồi trang trong log `next dev`, hoặc `npm run build` để xem kích thước bundle từng route (First Load JS).

## 4. Báo cáo kết quả (2–4 dòng)
- tsc/build: đạt hay lỗi (dán lỗi nếu có).
- Responsive: số trang OK/TRÀN ở từng độ rộng, lỗi nhìn thấy trên ảnh.
- Phần **chưa kiểm tra được** và lý do (vd thiếu cookie, trang cần id cụ thể).
