-- BCC-01: NV318 và NV319 bị gán nhầm cho nhau; bảng công của Kế toán là đúng:
--   NV318 = Nguyễn Sỹ Long (lái xe), NV319 = Nguyễn Văn Duy (truyền thông).
-- Chỉ đổi mã nhân viên khi cả hai hồ sơ còn đang sai đúng như trên, nên chạy lại hoặc chạy
-- trên DB đã sửa tay đều không đổi gì. Tên đăng nhập, mật khẩu, đơn từ giữ nguyên.
BEGIN;

DO $$
DECLARE
  duy_id uuid;
  long_id uuid;
BEGIN
  SELECT id INTO duy_id FROM public.users
   WHERE employee_code = 'NV318' AND email = 'duynv@trithucvietbn.com';
  SELECT id INTO long_id FROM public.users
   WHERE employee_code = 'NV319' AND email = 'longns@trithucvietbn.com';
  IF duy_id IS NULL OR long_id IS NULL THEN
    RETURN;
  END IF;

  -- employee_code là duy nhất nên phải bỏ trống một bên trước khi đổi.
  UPDATE public.users SET employee_code = NULL WHERE id = duy_id;
  UPDATE public.users SET employee_code = 'NV318', updated_at = NOW() WHERE id = long_id;
  UPDATE public.users SET employee_code = 'NV319', updated_at = NOW() WHERE id = duy_id;
END
$$;

COMMIT;
