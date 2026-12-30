-- BCC-14: Chấm công theo giờ ngay trên ứng dụng (Bảo vệ, Lễ tân, phòng quản lý).
-- hourly_check_members: ai phải chấm, từ ngày nào, những giờ nào. Đổi giờ chấm thì đóng dòng cũ, thêm dòng mới,
--   để các ngày đã qua vẫn tính theo giờ cũ. auto_deduct: thiếu lần chấm thì tự trừ giờ công.
-- hourly_checks: mỗi người mỗi giờ một ảnh, giữ lần chấm sớm nhất. taken_at là giờ chụp, created_at là lúc gửi lên.
-- hourly_check_adjustments: Admin sửa số giờ bị trừ của một ngày.
-- Chỉ thêm bảng, không đổi dữ liệu cũ.
-- Hoàn tác: DROP TABLE public.hourly_check_adjustments, public.hourly_checks, public.hourly_check_members;
BEGIN;

CREATE TABLE IF NOT EXISTS public.hourly_check_members (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  starts_on date NOT NULL,
  ends_on date CHECK (ends_on >= starts_on),
  required_hours smallint[] NOT NULL
    CHECK (cardinality(required_hours) > 0 AND 0 <= ALL (required_hours) AND 23 >= ALL (required_hours)),
  auto_deduct boolean NOT NULL,
  created_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamp with time zone NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, starts_on)
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_hourly_check_members_open
  ON public.hourly_check_members (user_id) WHERE ends_on IS NULL;

CREATE TABLE IF NOT EXISTS public.hourly_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  work_date date NOT NULL,
  hour smallint NOT NULL CHECK (hour BETWEEN 0 AND 23),
  taken_at timestamp with time zone NOT NULL,
  time_source text NOT NULL CHECK (time_source IN ('CAMERA', 'EXIF', 'WATERMARK')),
  latitude double precision CHECK (latitude BETWEEN -90 AND 90),
  longitude double precision CHECK (longitude BETWEEN -180 AND 180),
  accuracy_m real CHECK (accuracy_m >= 0),
  photo_data bytea NOT NULL,
  photo_type text NOT NULL CHECK (photo_type IN ('image/jpeg', 'image/png')),
  photo_hash text NOT NULL UNIQUE,
  created_at timestamp with time zone NOT NULL DEFAULT NOW(),
  CHECK ((latitude IS NULL) = (longitude IS NULL)),
  UNIQUE (user_id, work_date, hour)
);
CREATE INDEX IF NOT EXISTS idx_hourly_checks_date ON public.hourly_checks (work_date);

CREATE TABLE IF NOT EXISTS public.hourly_check_adjustments (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  work_date date NOT NULL,
  deducted_hours numeric(3, 1) NOT NULL CHECK (deducted_hours BETWEEN 0 AND 12),
  note text NOT NULL DEFAULT '' CHECK (char_length(note) <= 300),
  updated_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  updated_at timestamp with time zone NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, work_date)
);

COMMIT;
