-- BCC-06: Bản sao nguyên nội dung mọi sheet của file Google Sheet bảng công, kể cả sheet ẩn.
-- Thay toàn bộ mỗi lần đồng bộ. Có thể có lương, số tài khoản, CCCD: chỉ Kế toán, Giám đốc, Admin xem.
-- Hoàn tác: DROP TABLE public.sheet_tabs;
BEGIN;

CREATE TABLE IF NOT EXISTS public.sheet_tabs (
  -- Thứ tự sheet trong file, từ 0.
  position integer PRIMARY KEY,
  name text NOT NULL UNIQUE,
  -- Sheet đang ẩn trong file.
  hidden boolean NOT NULL,
  -- Các dòng có dữ liệu: [{n: số dòng, cells: [chữ hiện trong ô], notes?: {cột: ghi chú}}]
  rows jsonb NOT NULL,
  synced_at timestamp with time zone NOT NULL DEFAULT NOW()
);

COMMIT;
