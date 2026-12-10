-- Tăng ca sau 18:00 cho đơn ra ngoài (OT-01).
-- Chạy trong một transaction; chạy lại nhiều lần vẫn an toàn.
-- Chỉ thêm cột, không sửa dữ liệu đơn.
--
-- overtime_cap_minutes: số phút tăng ca tối đa mỗi đơn.
--   60  = nhân viên thường (18:00–19:00)
--   180 = lái xe, tạp vụ, bảo vệ (18:00–21:00)
--
-- Hoàn tác:
--   ALTER TABLE public.users DROP COLUMN IF EXISTS overtime_cap_minutes;
BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS overtime_cap_minutes integer NOT NULL DEFAULT 60;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_overtime_cap_minutes_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_overtime_cap_minutes_check
  CHECK (overtime_cap_minutes BETWEEN 0 AND 600);

-- Gán 180 phút cho bảo vệ, lái xe/tài xế, tạp vụ (chỉ người còn ở mức mặc định).
UPDATE public.users
SET overtime_cap_minutes = 180
WHERE overtime_cap_minutes = 60
  AND (
    role = 'SECURITY'
    OR position ILIKE '%bảo vệ%'
    OR position ILIKE '%bao ve%'
    OR position ILIKE '%lái xe%'
    OR position ILIKE '%lai xe%'
    OR position ILIKE '%tài xế%'
    OR position ILIKE '%tai xe%'
    OR position ILIKE '%tạp vụ%'
    OR position ILIKE '%tap vu%'
  );

COMMIT;

-- Kiểm tra danh sách được 180 phút:
--   SELECT full_name, role, position FROM public.users
--   WHERE overtime_cap_minutes = 180 ORDER BY full_name;
