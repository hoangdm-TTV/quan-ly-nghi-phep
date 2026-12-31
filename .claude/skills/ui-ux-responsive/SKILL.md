---
name: ui-ux-responsive
description: Quy chuẩn giao diện và responsive cho web Quản lý nghỉ phép (Next.js 15 + Tailwind 3). Dùng khi tạo/sửa trang, component, form, bảng, modal hoặc khi người dùng nói "giao diện", "responsive", "mobile", "điện thoại", "đẹp hơn", "bị vỡ", "bị tràn".
---

# UI/UX Responsive – Quản lý nghỉ phép

Mục tiêu: đẹp, chuyên nghiệp, dùng tốt trên điện thoại (360–440px) lẫn máy tính (1440px), chạy được trên iOS 12.5 và Chrome 66.

## Nhận diện
- Màu chủ đạo `brand` (`#005a3c`, hover `brand-dark` `#044e3f`, khai báo ở `tailwind.config.ts`; không viết mã màu trực tiếp trong class); nền trang `#f1f5f9`; viền `slate-200`; chữ phụ `slate-500`.
- Thẻ/khối: `rounded-2xl border border-slate-200 bg-white shadow-xs p-5 sm:p-6`.
- Nút: `components/ui/button.tsx` (variant primary/secondary/danger/ghost, `loading`; link giống nút dùng `buttonClassName`). Nút gửi form: `PendingSubmitButton`; cần hỏi lại: `ConfirmSubmitButton`/`ConfirmDialog`, không dùng `window.confirm`.
- Danh sách rỗng: `components/shared/empty-state.tsx` (card/box/inline). Menu thả: hook `useDismiss` (bấm ra ngoài, Escape).
- Icon: `lucide-react`. Không thêm thư viện UI mới khi chưa được duyệt.
- Nhãn trạng thái: `<StatusBadge {...leaveStatusDisplay(status)} />` / `outOfficeStatusDisplay(status, kind)` (`lib/requests/status-display.ts`).

## Breakpoint & bố cục
- Mobile-first. Sidebar cố định từ `lg` (`lg:pl-72`), dưới `lg` là menu trượt.
- Lưới: luôn bắt đầu 1 cột, tăng dần: `grid-cols-1 min-[420px]:grid-cols-2 xl:grid-cols-4`. Tránh `grid-cols-2/3` trần nếu nội dung có chữ dài.
- Flex hàng ngang chứa chữ: thêm `min-w-0` cho phần tử co giãn và `truncate`/`line-clamp-2` cho chữ; phần cố định dùng `shrink-0`.
- Cụm không được ngắt (khoảng ngày, giờ, "x ngày"): bọc `whitespace-nowrap`, để icon cùng cụm.

## Quy tắc bắt buộc (bài học đã gặp)
1. **Ô nhập trên mobile bị ép 16px** (`app/globals.css`, chống iOS zoom). Không dùng `h-10` + `py-*` cho `input/select` → chữ bị cắt. Dùng `min-h-11 mouse:min-h-10 py-2`.
2. **Nút trợ lý nổi, kéo được** (`assistant-launcher.tsx`; mặc định góc phải dưới, từ `sm` to hơn và có chữ, tự ẩn khi cuộn xuống; tên ở `lib/assistant/name.ts`): vùng `main` đã chừa chỗ ở đáy (`dashboard-shell.tsx`). Nội dung cuối trang/pagination không được đặt `fixed bottom` đè lên.
3. **Bảng trên mobile**: dưới `md` hiển thị danh sách thẻ (`<ul className="divide-y md:hidden">`), bảng bọc `hidden overflow-x-auto md:block`. Thẻ: tên đậm + dòng phụ `text-xs text-slate-500` + badge/số liệu bên phải `shrink-0`.
4. **Vùng chạm** ≥ 44px trên mọi máy cảm ứng, kể cả máy tính bảng (`h-11 w-11`, `min-h-11`). Muốn gọn hơn cho chuột thì dùng `mouse:` (`mouse:h-9`, `mouse:min-h-0`; khai báo ở `tailwind.config.ts`), KHÔNG dùng `sm:` để thu nhỏ nút, có `aria-label` cho nút chỉ có icon.
5. Modal/menu thả: `w-[min(18rem,calc(100vw-1.5rem))]`, `max-h-[85vh] overflow-y-auto`; hộp thoại dùng `components/shared/modal.tsx`.
   - **Phân trang** (mọi danh sách, kể cả trang mới): dùng `components/shared/pagination-controls.tsx` (số trang + chọn 10/20/50 dòng), đặt ở cuối thẻ danh sách. Đọc URL và cắt trang bằng `lib/pagination.ts` (`parsePageRequest`; danh sách đã đọc sẵn dùng `paginate`, đọc từ DB thì đếm trước rồi `pageOf`). Danh sách là thẻ rời thì thêm `standalone`. Không tự viết nút Trước/Tiếp, không chỉ hiện "N dòng mới nhất".
6. Không đặt độ rộng cố định lớn (`w-[36rem]`, `min-w-[640px]`) ngoài vùng `overflow-x-auto`.
7. **Máy đời cũ (iOS 12.5, Chrome 66)**: không dùng `:has()`/`has-[]`; chiều cao màn hình dùng `var(--app-vh)` thay `dvh`; chừa mép bằng `var(--safe-bottom|left|right)`, không viết `env()` trong class. `gap` của flex tự đổi sang margin (`tailwind.config.ts`).
8. Không thêm `loading.tsx` (bấm Back nhanh giữ nội dung cũ). Link menu dùng `components/shared/menu-link.tsx`, chờ dữ liệu dùng `<Suspense>` + `skeleton.tsx`.
9. Trang in `app/(print)/` có layout riêng — không áp quy tắc responsive ở đây.

## Quy trình khi sửa giao diện
1. Đọc đúng component cần sửa, tìm component tương tự để tái sử dụng (xem skill `clean-code-architecture`).
2. Sửa bằng class Tailwind, không đổi logic/dữ liệu nếu không được yêu cầu.
3. Kiểm tra bằng skill `performance-testing` (typecheck, lint, test + `scripts/ui-check.mjs` ở 375/768/1440) và **xem ảnh chụp**, không chỉ dựa vào số đo.
4. Báo lại: lỗi gì, sửa ở file nào, ảnh trước/sau ở đâu.
