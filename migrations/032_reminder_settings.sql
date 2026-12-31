-- NT-02: Admin bật/tắt và chọn giờ tự nhắc đơn chờ quá 24 giờ ngay trên web (/admin/reminders).
-- 1 dòng (id = 1). Không có dòng → dùng REMINDER_HOUR trong .env. Bản app cũ không đọc bảng này.
-- Hoàn tác: DROP TABLE public.reminder_settings;
BEGIN;

CREATE TABLE IF NOT EXISTS public.reminder_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL,
  -- Giờ Việt Nam; từ 18 giờ thì không nhắc nữa.
  hour smallint NOT NULL CHECK (hour BETWEEN 0 AND 17),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW()
);

COMMIT;
