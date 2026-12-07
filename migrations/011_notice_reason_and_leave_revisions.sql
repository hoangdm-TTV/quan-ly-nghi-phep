-- Gộp 2 thay đổi, chạy trong một transaction; chạy lại nhiều lần vẫn an toàn.
--
-- Phần 1: Lý do mở ngoại lệ báo trước không còn bắt buộc.
-- Phần 2: Cập nhật đơn nghỉ phép đã hoàn tất và duyệt lại theo luồng.
--   approved_snapshot lưu bản đã duyệt (thông tin, trạng thái, chữ ký người duyệt)
--   để khôi phục khi bản cập nhật bị từ chối hoặc người nộp huỷ cập nhật.
-- Chỉ thêm cột và nới ràng buộc, không sửa dữ liệu cũ.
--
-- Hoàn tác phần 1 (chỉ khi chưa có dòng nào để trống lý do):
--   ALTER TABLE public.leave_notice_exceptions
--     DROP CONSTRAINT IF EXISTS leave_notice_exceptions_reason_check;
--   ALTER TABLE public.leave_notice_exceptions
--     ALTER COLUMN reason SET NOT NULL;
--   ALTER TABLE public.leave_notice_exceptions
--     ADD CONSTRAINT leave_notice_exceptions_reason_check
--     CHECK (char_length(btrim(reason)) BETWEEN 5 AND 1000);
-- Hoàn tác phần 2 (chỉ khi chưa có dòng lịch sử REVISED / REVISION_*):
--   ALTER TABLE public.leave_requests DROP COLUMN IF EXISTS approved_snapshot;
--   ALTER TABLE public.request_change_history
--     DROP CONSTRAINT IF EXISTS request_change_history_action_check;
--   ALTER TABLE public.request_change_history
--     ADD CONSTRAINT request_change_history_action_check
--     CHECK (action IN ('CREATED', 'UPDATED', 'CANCELLED',
--                       'RETURN_DOCUMENT_UPLOADED', 'LEAVE_DOCUMENT_UPLOADED'));
BEGIN;

-- Phần 1 ------------------------------------------------------------------
DO $$
DECLARE
  constraint_name text;
BEGIN
  FOR constraint_name IN
    SELECT con.conname
      FROM pg_constraint con
     WHERE con.conrelid = 'public.leave_notice_exceptions'::regclass
       AND con.contype = 'c'
       AND pg_get_constraintdef(con.oid) ILIKE '%reason%'
  LOOP
    EXECUTE format(
      'ALTER TABLE public.leave_notice_exceptions DROP CONSTRAINT %I',
      constraint_name
    );
  END LOOP;
END $$;

ALTER TABLE public.leave_notice_exceptions
  ALTER COLUMN reason DROP NOT NULL;

ALTER TABLE public.leave_notice_exceptions
  ADD CONSTRAINT leave_notice_exceptions_reason_check
  CHECK (reason IS NULL OR char_length(btrim(reason)) BETWEEN 1 AND 1000);

-- Phần 2 ------------------------------------------------------------------
ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS approved_snapshot jsonb;

ALTER TABLE public.request_change_history
  DROP CONSTRAINT IF EXISTS request_change_history_action_check;

ALTER TABLE public.request_change_history
  ADD CONSTRAINT request_change_history_action_check
  CHECK (
    action IN (
      -- Giữ nguyên các giá trị đã có từ migration 002.
      'CREATED',
      'UPDATED',
      'CANCELLED',
      'RETURN_DOCUMENT_UPLOADED',
      'LEAVE_DOCUMENT_UPLOADED',
      -- Mới: cập nhật đơn đã duyệt.
      'REVISED',
      'REVISION_REJECTED',
      'REVISION_CANCELLED'
    )
  );

COMMIT;
