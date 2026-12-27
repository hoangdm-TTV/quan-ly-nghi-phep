-- BCC-01: Bảng công theo tháng, Kế toán tải lên từ file Excel rồi công bố.
-- Mỗi tháng có tối đa 1 bản nháp và 1 bản đã công bố; công bố bản nháp thì thay bản cũ.
-- Hoàn tác: DROP TABLE public.timesheet_rows; DROP TABLE public.timesheets;
BEGIN;

CREATE TABLE IF NOT EXISTS public.timesheets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Luôn là ngày 1 của tháng.
  month date NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PUBLISHED')),
  file_name text NOT NULL,
  sheet_name text NOT NULL,
  -- FALSE: file mới có giờ vào/ra, chưa tổng hợp số công.
  has_totals boolean NOT NULL,
  -- Các điểm cần kiểm tra: [{kind, employeeCode, employeeName, message}]
  issues jsonb NOT NULL DEFAULT '[]'::jsonb,
  uploaded_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  uploaded_at timestamp with time zone NOT NULL DEFAULT NOW(),
  published_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  published_at timestamp with time zone,
  UNIQUE (month, status)
);

CREATE TABLE IF NOT EXISTS public.timesheet_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  timesheet_id uuid NOT NULL REFERENCES public.timesheets(id) ON DELETE CASCADE,
  row_order integer NOT NULL,
  -- NULL: chưa khớp được tài khoản nào (thiếu mã, sai tên, chưa có tài khoản).
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  employee_code text,
  employee_name text NOT NULL,
  section text NOT NULL DEFAULT '',
  -- Mảng theo ngày 1..31: [[ca ngày, tăng ca ngày, ca đêm, tăng ca đêm], ...], giữ nguyên chữ trong file.
  days jsonb NOT NULL,
  -- Các cột tổng trong file (TimesheetTotals), NULL khi file chưa tổng hợp.
  totals jsonb,
  UNIQUE (timesheet_id, row_order)
);

CREATE INDEX IF NOT EXISTS idx_timesheet_rows_user ON public.timesheet_rows (user_id);
-- Một người chỉ có 1 dòng trong mỗi bảng công.
CREATE UNIQUE INDEX IF NOT EXISTS timesheet_rows_sheet_user_unique
  ON public.timesheet_rows (timesheet_id, user_id) WHERE user_id IS NOT NULL;

COMMIT;
