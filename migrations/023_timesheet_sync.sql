-- BCC-02: Đồng bộ bảng công hằng ngày từ Google Sheet.
-- PROVISIONAL = "Tạm tính": bản đồng bộ, nhân viên xem được, bị thay mỗi lần đồng bộ cho tới khi
-- Kế toán chốt (thành PUBLISHED). Tháng đã chốt thì không đồng bộ nữa.
-- Hoàn tác: DELETE FROM timesheets WHERE status = 'PROVISIONAL'; DROP TABLE timesheet_sync;
--   DROP INDEX timesheets_visible_month_unique; ALTER TABLE timesheets DROP COLUMN source;
BEGIN;

ALTER TABLE public.timesheets DROP CONSTRAINT IF EXISTS timesheets_status_check;
ALTER TABLE public.timesheets ADD CONSTRAINT timesheets_status_check
  CHECK (status IN ('DRAFT', 'PROVISIONAL', 'PUBLISHED'));
ALTER TABLE public.timesheets ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'UPLOAD'
  CHECK (source IN ('UPLOAD', 'SYNC'));

-- Mỗi tháng nhân viên chỉ thấy đúng một bản.
CREATE UNIQUE INDEX IF NOT EXISTS timesheets_visible_month_unique
  ON public.timesheets (month) WHERE status <> 'DRAFT';

-- Chỉ 1 dòng (id = 1).
CREATE TABLE IF NOT EXISTS public.timesheet_sync (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  enabled boolean NOT NULL DEFAULT FALSE,
  file_id text,
  -- Giờ Việt Nam.
  run_time time NOT NULL DEFAULT '12:00',
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW(),
  -- Lần chạy theo lịch gần nhất (ngày VN) và số lần đã thử trong ngày đó.
  last_run_date date,
  attempts integer NOT NULL DEFAULT 0,
  -- Lần chạy gần nhất, kể cả bấm tay. RETRY: lỗi tạm thời, sẽ tự thử lại.
  last_run_at timestamp with time zone,
  last_status text CHECK (last_status IN ('RUNNING', 'OK', 'RETRY', 'ERROR')),
  last_message text,
  CHECK (NOT enabled OR file_id IS NOT NULL)
);
INSERT INTO public.timesheet_sync (id) VALUES (1) ON CONFLICT DO NOTHING;

COMMIT;
