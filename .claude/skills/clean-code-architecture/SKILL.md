---
name: clean-code-architecture
description: Quy chuẩn cấu trúc thư mục, tách component, tái sử dụng và làm sạch code cho web Quản lý nghỉ phép (Next.js 15 App Router, React 19, TypeScript, PostgreSQL qua pg). Dùng khi thêm tính năng, refactor, tạo component/file mới, hoặc khi người dùng nói "clean code", "tối ưu cấu trúc", "tách component", "code bị lặp".
---

# Clean Code & Architecture – Quản lý nghỉ phép

## Cấu trúc thư mục (giữ nguyên quy ước)
| Thư mục | Chứa gì |
|---|---|
| `app/(dashboard)/<route>/page.tsx` | Server component: lấy session, gọi `lib/*/queries`, render. Không viết SQL ở đây. |
| `app/(print)/` | Trang in mẫu đơn, layout riêng. |
| `components/<miền>/` | UI theo miền: `leave`, `out-office`, `dashboard`, `timesheet`, `hourly-checks`, `requests` (dùng chung 2 loại đơn)… |
| `components/ui/`, `components/shared/` | Thành phần dùng chung: `button`; `modal`, `pagination-controls`, `empty-state`, `status-badge`… |
| `lib/<miền>/queries.ts` | Đọc DB (SQL tham số hoá `$1`). Miền lớn tách thành `queries/`, `queries.ts` chỉ re-export (vd `lib/dashboard`, `lib/out-office`). Cột và JOIN dùng chung để ở một hằng (`lib/out-office/queries/select.ts`, `LEAVE_DETAIL_SELECT_SQL`), không chép lại câu SELECT. |
| `lib/<miền>/actions.ts` | Server Actions ghi DB, luôn kiểm tra quyền (`lib/auth/permissions.ts`, `roles.ts`, `data-scope.ts`). `leave`, `out-office`, `admin` tách vào `actions/`; quy tắc thuần ở `*-rules.ts`, SQL dùng chung ở `*-store.ts`. `actions.ts` chỉ re-export, không khai báo `"use server"`. |
| `lib/db/` | `pool`, `withTransaction` (nơi duy nhất viết BEGIN/COMMIT; bên trong luôn dùng `client`), `runInBatches`. |
| `lib/validation/`, `lib/date-time.ts`, `lib/pagination.ts` | Helper dùng chung: uuid, ngày, chữ ký tệp, định dạng ngày giờ, phân trang. |
| `lib/types/` | Kiểu dữ liệu dùng chung. |
| `migrations/` | Thay đổi schema – chỉ thêm file mới, không sửa file cũ. |

## Nguyên tắc
1. **Tái sử dụng trước khi viết mới.** Tìm trong `components/shared`, `components/requests` (vd `pagination-controls`, `modal`, `employee-combobox`, `scope-filter-form`, `request-review-modal`, `request-history-timeline`, `clickable-request-row`, `queue-request-header`, `pending-editor-parts`, `request-list-page` + `lib/requests/list-view.ts` cho trang danh sách đơn), `status-badge` + `lib/requests/status-display.ts`, `lib/http/file-response.ts` cho route trả tệp.
2. **Server vs Client**: mặc định server component. Chỉ thêm `"use client"` khi cần state/sự kiện/trình duyệt; giữ phần client nhỏ nhất có thể (tách ra component con).
3. **Một file một trách nhiệm.** Page > ~300 dòng hoặc khối JSX lặp ≥ 2 lần → tách component trong `components/<miền>/`.
4. **Class Tailwind dài lặp lại** → gom thành hằng số trong file (vd `const scopeFilterControlClassName = "..."`) hoặc component nhỏ.
5. **Đặt tên**: file `kebab-case.tsx`, component `PascalCase`, hàm/biến `camelCase`, nhãn hiển thị tiếng Việt, định danh code tiếng Anh.
6. **Bảo mật**: mọi action ghi DB phải xác thực session + quyền phía server; không tin dữ liệu từ client; validate bằng `zod`. API ghi dữ liệu qua `lib/http/request-guard.ts`.
7. **Không** để code chết, `console.log` gỡ lỗi, comment thừa; comment chỉ giải thích *vì sao*.
8. **Không** thêm dependency mới khi chưa được người dùng duyệt.

## Quy trình refactor
1. Xác định phạm vi nhỏ nhất; liệt kê file ảnh hưởng.
2. Refactor không đổi hành vi (cùng output UI/dữ liệu).
3. Chạy typecheck, lint, test và kiểm tra giao diện theo skill `performance-testing`.
4. Báo lại: đã gộp/tách gì, file nào, cách hoàn tác (`git checkout -- <file>`).
