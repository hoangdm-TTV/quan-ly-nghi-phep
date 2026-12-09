-- Nhân viên tự xác nhận đã về bằng ảnh Timemark (OO-PHOTO-01).
-- Chạy trong một transaction; chạy lại nhiều lần vẫn an toàn.
-- Chỉ thêm cột và nới ràng buộc, không sửa dữ liệu cũ.
--
-- return_method: ACCOUNTANT (Kế toán xác nhận) | PHOTO (nhân viên tải ảnh). NULL = đơn cũ.
-- return_photo_taken_at: giờ chụp đọc từ EXIF (nếu có), chỉ để tham khảo.
--
-- Hoàn tác (chỉ khi chưa có dòng lịch sử RETURN_PHOTO):
--   ALTER TABLE public.out_office_requests
--     DROP COLUMN IF EXISTS return_method,
--     DROP COLUMN IF EXISTS return_photo_data,
--     DROP COLUMN IF EXISTS return_photo_type,
--     DROP COLUMN IF EXISTS return_photo_taken_at;
--   ALTER TABLE public.approval_history
--     DROP CONSTRAINT IF EXISTS approval_history_action_check;
--   ALTER TABLE public.approval_history
--     ADD CONSTRAINT approval_history_action_check
--     CHECK (action IN ('APPROVED_LEAD', 'APPROVED_DIRECTOR', 'APPROVED_ADMIN',
--                       'REJECTED', 'RETURN_CONFIRMED', 'DEPARTURE_CONFIRMED'));
BEGIN;

ALTER TABLE public.out_office_requests
  ADD COLUMN IF NOT EXISTS return_method varchar(20),
  ADD COLUMN IF NOT EXISTS return_photo_data bytea,
  ADD COLUMN IF NOT EXISTS return_photo_type varchar(20),
  ADD COLUMN IF NOT EXISTS return_photo_taken_at timestamptz;

ALTER TABLE public.out_office_requests
  DROP CONSTRAINT IF EXISTS out_office_requests_return_method_check;
ALTER TABLE public.out_office_requests
  ADD CONSTRAINT out_office_requests_return_method_check
  CHECK (return_method IS NULL OR return_method IN ('ACCOUNTANT', 'PHOTO'));

ALTER TABLE public.approval_history
  DROP CONSTRAINT IF EXISTS approval_history_action_check;
ALTER TABLE public.approval_history
  ADD CONSTRAINT approval_history_action_check
  CHECK (action IN ('APPROVED_LEAD', 'APPROVED_DIRECTOR', 'APPROVED_ADMIN',
                    'REJECTED', 'RETURN_CONFIRMED', 'DEPARTURE_CONFIRMED',
                    'RETURN_PHOTO'));

COMMIT;
