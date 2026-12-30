-- HV-02: Trang "Đánh giá hành vi": cài đặt trên web, đối chiếu giờ chấm công, ghi chú nhắc nhở, tóm tắt tháng.
-- behavior_settings: 1 dòng (id = 1). Không có dòng → dùng mặc định trong lib/behavior/settings.ts.
-- behavior_attendance_exemptions: người không đối chiếu giờ chấm công (vd được về sớm theo chế độ).
-- behavior_notes: Admin đã trao đổi với ai, vì sao, hẹn xem lại ngày nào. Nhân viên không thấy.
-- behavior_monthly_summaries: tháng đã gửi tóm tắt, để không gửi hai lần.
-- Index trên out_office_requests: tra đơn của một người trong một ngày khi đối chiếu giờ chấm công.
-- Hoàn tác: DROP TABLE public.behavior_settings, public.behavior_attendance_exemptions,
--           public.behavior_notes, public.behavior_monthly_summaries;
--           DROP INDEX public.idx_out_office_employee_date;
BEGIN;

CREATE TABLE IF NOT EXISTS public.behavior_settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  settings jsonb NOT NULL,
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.behavior_attendance_exemptions (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.behavior_notes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  talked_on date NOT NULL,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 500),
  review_on date CHECK (review_on > talked_on),
  reviewed_at timestamp with time zone,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_behavior_notes_user ON public.behavior_notes (user_id, talked_on DESC);
CREATE INDEX IF NOT EXISTS idx_behavior_notes_review
  ON public.behavior_notes (review_on) WHERE review_on IS NOT NULL AND reviewed_at IS NULL;

CREATE TABLE IF NOT EXISTS public.behavior_monthly_summaries (
  month date PRIMARY KEY CHECK (EXTRACT(DAY FROM month) = 1),
  sent_at timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_out_office_employee_date
  ON public.out_office_requests (employee_id, request_date);

COMMIT;
