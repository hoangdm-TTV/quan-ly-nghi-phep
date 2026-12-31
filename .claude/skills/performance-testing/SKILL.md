---
name: performance-testing
description: Kiểm tra lỗi, responsive và hiệu năng cho web Quản lý nghỉ phép trước khi báo xong hoặc commit. Dùng sau mỗi lần sửa code, hoặc khi người dùng nói "test", "kiểm tra", "chạy thử", "tối ưu tốc độ", "chậm", "hiệu năng".
---

# Performance & Testing – Quản lý nghỉ phép

Chạy lệnh từ PowerShell/cmd ở `D:\quan-ly-nghi-phep` (chữ D HOA). Từ Git Bash, Vitest báo lỗi "reading 'config'" và Next lỗi 500 manifest.

## 1. Kiểm tra bắt buộc sau khi sửa code
```bash
npm run typecheck         # phải exit 0
npm run lint              # ESLint 9, eslint.config.mjs
npm test                  # unit test Vitest (tests/unit/)
npm run build             # trước khi commit/triển khai (lâu hơn; bắt lỗi server/client component)
```
CI (`.github/workflows/ci.yml`) chạy typecheck, lint, unit test khi đẩy lên `main`. Hai bộ sau chỉ chạy tay, cần `TEST_DATABASE_URL` (DB localhost tên kết thúc `_test`, **bị xoá sạch mỗi lần chạy**; không chạy cùng lúc trên một DB):
```bash
npm run test:integration  # khi đụng server action, SQL, API
npm run test:e2e          # sau npm run build; khi đụng giao diện, luồng đơn (Playwright: desktop, 375px, iPhone, Android)
```
Vừa xoá hoặc đổi tên route mà typecheck/build báo thiếu module trong `.next-dev/types` thì dọn thư mục đó.

## 2. Kiểm tra responsive (khi đụng giao diện)
1. Chạy dev server ở cổng riêng (nền): `npx next dev -p 3123`.
2. Trang cần đăng nhập: xin người dùng giá trị cookie `app_session_id` (F12 → Application → Cookies), lấy sau khi đăng nhập ở app chạy trên máy này; cookie của web thật không dùng được vì khác DB. **Không** tự chèn session vào DB, không lưu cookie vào file trong repo.
3. Chạy:
   ```bash
   MSYS_NO_PATHCONV=1 UI_BASE_URL=http://localhost:3123 UI_SESSION_ID=<cookie> \
     node scripts/ui-check.mjs --widths=375,768,1440 / /leave /out-office /holidays
   ```
   - Exit 1 + dòng `TRÀN` = có phần tử tràn ngang → sửa theo skill `ui-ux-responsive`.
   - Ảnh lưu ở thư mục tạm (`%TEMP%/ui-check`), đổi bằng `--out=`.
4. **Mở và xem ảnh** các trang đã sửa (chữ bị cắt, đè nút, xuống dòng xấu không đo được bằng số).

Danh sách trang chính: `/`, `/dashboard/details`, `/leave`, `/leave/new`, `/out-office`, `/out-office/new`, `/approvals/leave`, `/approvals/out-office`, `/approvals/out-office/departures`, `/approvals/out-office/returns`, `/employees`, `/reports`, `/holidays`, `/profile`, `/hourly-check`, `/admin/hr`, `/admin/behavior`, `/admin/reminders`, `/admin/usage`, `/admin/ai-monitor`, `/timesheet/company`, `/timesheet/attendance`, `/timesheet/hourly`, `/timesheet/sheets`, `/timesheet/import`, `/login`. Phần `/timesheet/*` và `/admin/*` cần tài khoản Admin.

## 3. Hiệu năng – điểm cần để ý
- Tab đang hiện hỏi nền `/api/updates` (`components/dashboard/use-updates.ts`): người có hàng đợi cứ 14 giây, người khác 1–5 phút. Có tin mới, hoặc quá 5 phút mà vẫn đang dùng, thì gọi `router.refresh()` → mọi server component trong layout chạy lại query. Giữ query của layout/page và `lib/dashboard/updates.ts` nhẹ; cần thêm dữ liệu nền thì gộp vào lượt hỏi này, không mở lượt hỏi riêng.
- SQL: luôn có `LIMIT`/phân trang (dùng `lib/pagination.ts`, mặc định 20 dòng), lọc theo phạm vi dữ liệu ở SQL chứ không lọc trong JS; tránh N+1 (gom bằng JOIN/`ANY($1)`).
- `next/image` chỉ dùng cho logo (tối ưu ảnh của Next đã tắt); ảnh người dùng tải lên phải thu nhỏ trước khi lưu. Component nặng chỉ dùng ở client thì dùng `next/dynamic` như khung chat trợ lý.
- Đo nhanh: thời gian phản hồi trang trong log `next dev`, hoặc `npm run build` để xem kích thước bundle từng route (First Load JS).

## 4. Báo cáo kết quả (2–4 dòng)
- typecheck/lint/test/build: đạt hay lỗi (dán lỗi nếu có).
- Responsive: số trang OK/TRÀN ở từng độ rộng, lỗi nhìn thấy trên ảnh.
- Phần **chưa kiểm tra được** và lý do (vd thiếu cookie, trang cần id cụ thể).
