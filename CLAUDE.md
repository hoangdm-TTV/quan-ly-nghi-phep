# Quản lý nghỉ phép & đơn ra ngoài

App nội bộ: nghỉ phép, ra ngoài, bảng công, trợ lý AI. Next.js 15.5 (App Router), React 19, TypeScript, Tailwind 3, PostgreSQL 18 qua `pg` (SQL viết tay, không ORM). Giao diện và tài liệu tiếng Việt, định danh code tiếng Anh.

Đọc thêm: `PROGRESS.md` (việc đang làm, quyết định đã chốt), `README.md` (cài đặt, migration, Docker, VPS), `.claude/skills/` (quy chuẩn code, giao diện, kiểm tra).

## Điều cấm
- Không nâng Next 16: chỉ hỗ trợ Safari ≥ 16.4, app phải chạy trên iOS 12.5 và Chrome 66.
- Không dùng CSS/JS mà iOS 12.5 hoặc Chrome 66 chưa có khi không có dự phòng: `:has()`, `dvh` (dùng `var(--app-vh)`), `env()` trong class (dùng `var(--safe-*)`), regex lookbehind. Hàm trình duyệt còn thiếu thì bù ở `lib/browser/old-browsers.ts`. Không nạp `zod` vào component client.
- Không thêm `loading.tsx`: với Next 15.5, bấm Back nhanh sẽ giữ nội dung cũ.
- Không gỡ `scripts/patch-react-suspense-loader.cjs`: thiếu nó, lọc và gửi form bị treo khi trang có `<Suspense>`.
- Danh sách mới phải dùng `components/shared/pagination-controls.tsx` + `lib/pagination.ts`; không tự viết nút Trước/Tiếp, không cắt "N dòng mới nhất".
- Không sửa, đổi tên file đã có trong `migrations/`; chỉ thêm file số tiếp theo.
- Không sửa tài khoản thật trong DB, không chạy test hay seed trên DB thật.
- Không commit, push, thêm thư viện khi chưa được yêu cầu. Không commit `.env`.

## Lệnh
Trên Windows, chạy từ PowerShell/cmd ở `D:\quan-ly-nghi-phep` (chữ D HOA). Chạy từ Git Bash thì Vitest và Next lỗi khó hiểu.

| Lệnh | Việc |
|---|---|
| `npm run dev` | Dev ở cổng 3000, ghi vào `.next-dev` |
| `npm run typecheck` · `npm run lint` · `npm test` | Kiểu, ESLint, unit test; CI chạy cả ba |
| `npx vitest run tests/unit/<file>.test.ts` | Một file unit test |
| `npm run test:integration` | Test tích hợp; cần `TEST_DATABASE_URL` |
| `npm run build` rồi `npm run test:e2e` | Playwright cổng 3100; cần `TEST_DATABASE_URL` |
| `npm run migrate` | Chạy migration còn thiếu |
| `npm run docker` | Build, sao lưu, migrate, thay app trên máy này |
| `bash deploy.sh` | Như trên, chạy trên VPS |

- `TEST_DATABASE_URL` phải là DB localhost có tên kết thúc `_test`, **bị xóa sạch mỗi lần chạy**. Không chạy tích hợp và e2e cùng lúc trên một DB.
- Xóa hoặc đổi tên route: dọn `.next-dev/types`, nếu không typecheck và build trên máy này báo lỗi.

## Cấu trúc
```text
app/(dashboard)/     Trang sau đăng nhập; page.tsx là server component, không viết SQL
app/(print)/         Trang in mẫu đơn, layout riêng
app/api/             Route handler: tải tệp, xuất Excel, cron nhắc đơn, trợ lý, /api/updates
components/ui/       Button, ô mật khẩu
components/shared/   Modal, phân trang, EmptyState, StatusBadge, ô chọn nhân viên
components/<miền>/   Giao diện theo miền; requests/ dùng chung cho hai loại đơn (khung trang danh sách: request-list-page)
lib/<miền>/          queries.ts (đọc), actions.ts (ghi), quy tắc nghiệp vụ; miền lớn tách vào queries/, actions/, file gốc chỉ re-export
lib/requests/        Phần chung của hai loại đơn: bộ lọc trang danh sách, trạng thái, hủy đơn
lib/auth/            Phiên, roles.ts (quyền), data-scope.ts (phạm vi dữ liệu)
lib/db/              pool, withTransaction, runInBatches
lib/browser/         Bù hàm cho điện thoại đời cũ, nạp trước app qua instrumentation-client.ts
lib/notifications/   notify(), người nhận, nội dung, Web Push
lib/maintenance/     Dọn dữ liệu quá hạn mỗi ngày
migrations/          SQL chạy theo thứ tự tên file
scripts/             Migrate, sao lưu, ui-check, công cụ chạy một lần
tests/               unit/, integration/, e2e/
docs/                Hướng dẫn, FAQ theo vai trò (trợ lý AI đọc), luật chấm công
```

## Quy ước chính
- Server Action: `requireAuth()`, kiểm tra quyền ở server, validate bằng `zod`.
- Quyền xét theo `roles` (nhiều vai trò), không theo `role`. Lọc phạm vi dữ liệu trong SQL.
- Transaction chỉ qua `withTransaction`; bên trong mọi truy vấn dùng `client`, không gọi `pool` hay `query()` thiếu client.
- API ghi dữ liệu phải qua `lib/http/request-guard.ts`.
- Đổi tính năng người dùng thấy thì sửa cả `docs/HUONG-DAN-SU-DUNG.md` và `docs/faq/`; đổi luật công thì sửa `docs/LUAT-CHAM-CONG.md`.
- File hoặc thư mục mới ở gốc mà app cần thì thêm vào `.dockerignore` (danh sách cho phép).

## Khi xong việc
Chạy typecheck, lint, unit test và phần test liên quan. Ghi việc xong vào cuối `HISTORY.md` (`- <ngày> <MÃ>: <một dòng>`), giữ `PROGRESS.md` dưới 10 KB. Kiểm tra bằng `git log` trước khi ghi "đã commit" hay "chưa commit".
