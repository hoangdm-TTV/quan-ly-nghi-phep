-- Cho phép trạng thái duyệt cấp 1 đã được workflow sử dụng.
BEGIN;

ALTER TABLE public.leave_requests
  DROP CONSTRAINT IF EXISTS leave_requests_status_check;

ALTER TABLE public.leave_requests
  ADD CONSTRAINT leave_requests_status_check
  CHECK (
    status IN (
      'PENDING',
      'APPROVED_BY_LEAD',
      'WAITING_FOR_DOC',
      'COMPLETED',
      'REJECTED',
      'CANCELLED'
    )
  );

COMMIT;
