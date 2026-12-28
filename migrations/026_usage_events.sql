-- MOB-01: Số liệu sử dụng ẩn danh của form tạo đơn (loại máy, mở form, gửi được/lỗi, thời gian điền).
-- Cố ý KHÔNG có user_id, IP, nội dung đơn hay giờ phút. Giữ 180 ngày.
-- Hoàn tác: DROP TABLE public.usage_events;
BEGIN;

CREATE TABLE IF NOT EXISTS public.usage_events (
  -- uuid thay vì số tăng dần để không suy ra thứ tự gửi trong ngày.
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_date date NOT NULL DEFAULT (NOW() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date,
  event text NOT NULL CHECK (event IN ('FORM_OPEN', 'SUBMIT_OK', 'SUBMIT_REJECTED', 'SUBMIT_FAILED')),
  form text NOT NULL CHECK (form IN ('LEAVE', 'OUT_OFFICE')),
  device text NOT NULL CHECK (device IN ('IPHONE_APP', 'IPHONE_WEB', 'ANDROID_APP', 'ANDROID_WEB', 'COMPUTER')),
  duration_seconds integer CHECK (duration_seconds BETWEEN 0 AND 86400)
);
CREATE INDEX IF NOT EXISTS idx_usage_events_date ON public.usage_events (event_date);

COMMIT;
