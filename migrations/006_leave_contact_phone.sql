-- Số điện thoại liên hệ lưu riêng trên mỗi đơn nghỉ phép.
BEGIN;

ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS contact_phone character varying(20);

COMMIT;
