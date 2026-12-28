-- BCC-08: Giữ giờ chấm công vào/ra. File bảng công ghi số giờ công đè lên chính các ô giờ vào/ra,
-- nên mỗi lần đồng bộ gộp giờ chấm vào đây, không mất khi file đã đổi sang số công.
-- Hoàn tác: DROP TABLE public.attendance_rows;
BEGIN;

CREATE TABLE IF NOT EXISTS public.attendance_rows (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- Luôn là ngày 1 của tháng.
  month date NOT NULL CHECK (EXTRACT(DAY FROM month) = 1),
  row_order integer NOT NULL,
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  employee_code text,
  employee_name text NOT NULL,
  section text NOT NULL DEFAULT '',
  -- Cùng dạng với timesheet_rows.days, nhưng chỉ có giờ chấm ("07:18") và ký hiệu ("P").
  days jsonb NOT NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW(),
  UNIQUE (month, row_order)
);
CREATE INDEX IF NOT EXISTS idx_attendance_rows_user ON public.attendance_rows (user_id);

-- Tháng đang có giờ vào/ra trong app: giữ ngay, không đợi lần đồng bộ sau.
INSERT INTO public.attendance_rows (month, row_order, user_id, employee_code, employee_name, section, days, updated_at)
SELECT t.month, r.row_order, r.user_id, r.employee_code, r.employee_name, r.section, r.days, t.uploaded_at
  FROM public.timesheet_rows r
  JOIN public.timesheets t ON t.id = r.timesheet_id
 WHERE t.status <> 'DRAFT' AND NOT t.has_totals
ON CONFLICT DO NOTHING;

COMMIT;
