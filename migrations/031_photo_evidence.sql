-- OPS-04: Giữ ảnh đủ lâu để đối chiếu khi khiếu nại về công, và xin đồng ý trước khi dùng ảnh của nhân viên.
-- hourly_deleted_checks: lần chấm Admin đã xóa, còn cả ảnh tới hết hạn giữ. Để bảng riêng nên số giờ công không tính nhầm
--   lần đã xóa, và bản app cũ vẫn chạy được với database này.
-- Khóa ngoại của 3 bảng chấm công theo giờ: chặn xóa nhân viên đã có dữ liệu chấm công (trước đây xóa theo, mất cả ảnh).
-- photo_holds: người đang khiếu nại thì không tự xóa ảnh.
-- photo_consents: ai đã đồng ý bản thông báo nào (PHOTO_NOTICE_VERSION trong lib/photos/rules.ts), lúc nào.
-- Hoàn tác: DROP TABLE public.hourly_deleted_checks, public.photo_holds, public.photo_consents;
BEGIN;

CREATE TABLE IF NOT EXISTS public.hourly_deleted_checks (
  id uuid PRIMARY KEY,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  work_date date NOT NULL,
  hour smallint NOT NULL,
  taken_at timestamp with time zone NOT NULL,
  time_source text NOT NULL,
  latitude double precision,
  longitude double precision,
  accuracy_m real,
  photo_data bytea,
  photo_type text NOT NULL,
  photo_hash text NOT NULL,
  created_at timestamp with time zone NOT NULL,
  deleted_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  deleted_at timestamp with time zone NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_hourly_deleted_checks_date ON public.hourly_deleted_checks (work_date, user_id);

ALTER TABLE public.hourly_checks
  DROP CONSTRAINT IF EXISTS hourly_checks_user_id_fkey,
  ADD CONSTRAINT hourly_checks_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;
ALTER TABLE public.hourly_check_members
  DROP CONSTRAINT IF EXISTS hourly_check_members_user_id_fkey,
  ADD CONSTRAINT hourly_check_members_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;
ALTER TABLE public.hourly_check_adjustments
  DROP CONSTRAINT IF EXISTS hourly_check_adjustments_user_id_fkey,
  ADD CONSTRAINT hourly_check_adjustments_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id) ON DELETE RESTRICT;

CREATE TABLE IF NOT EXISTS public.photo_holds (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (char_length(reason) BETWEEN 1 AND 300),
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.photo_consents (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  notice_version smallint NOT NULL,
  agreed_at timestamp with time zone NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, notice_version)
);

COMMIT;
