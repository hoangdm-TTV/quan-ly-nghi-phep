-- Ký đơn online và Kế toán xác nhận nhân viên đã quay lại.
-- Người làm đơn ký; người duyệt chỉ phê duyệt nên dòng của họ không có ảnh
-- chữ ký (signature_data = NULL).
-- Chỉ thêm cột/bảng mới, không sửa hay xoá dữ liệu cũ.
--
-- Hoàn tác phần chữ ký (nếu cần):
--   DROP TABLE IF EXISTS public.request_signatures;
--   ALTER TABLE public.users
--     DROP COLUMN IF EXISTS signature_data,
--     DROP COLUMN IF EXISTS signature_updated_at;
-- Hoàn tác phần xác nhận (nếu chưa có bản ghi RETURN_CONFIRMED):
--   ALTER TABLE public.approval_history
--     DROP CONSTRAINT IF EXISTS approval_history_action_check;
--   ALTER TABLE public.approval_history
--     ADD CONSTRAINT approval_history_action_check
--     CHECK (action IN ('APPROVED_LEAD', 'APPROVED_DIRECTOR', 'REJECTED'));
BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS signature_data text,
  ADD COLUMN IF NOT EXISTS signature_updated_at timestamp with time zone;

CREATE TABLE IF NOT EXISTS public.request_signatures (
    id uuid DEFAULT public.gen_random_uuid() NOT NULL PRIMARY KEY,
    request_type character varying(20) NOT NULL,
    request_id uuid NOT NULL,
    signer_role character varying(20) NOT NULL,
    signer_id uuid NOT NULL,
    signer_name character varying(255) NOT NULL,
    signature_data text,
    signed_at timestamp with time zone DEFAULT now() NOT NULL,
    CONSTRAINT request_signatures_request_type_check
      CHECK (request_type IN ('LEAVE', 'OUT_OFFICE')),
    CONSTRAINT request_signatures_signer_role_check
      CHECK (signer_role IN ('APPLICANT', 'LEAD', 'DIRECTOR', 'ADMIN')),
    CONSTRAINT request_signatures_unique_slot
      UNIQUE (request_type, request_id, signer_role)
);

-- Trường hợp đã chạy bản cũ của file này (cột còn NOT NULL): chạy lại vẫn an toàn.
ALTER TABLE public.request_signatures
  ALTER COLUMN signature_data DROP NOT NULL;

ALTER TABLE public.approval_history
  DROP CONSTRAINT IF EXISTS approval_history_action_check;

ALTER TABLE public.approval_history
  ADD CONSTRAINT approval_history_action_check
  CHECK (
    action IN (
      'APPROVED_LEAD',
      'APPROVED_DIRECTOR',
      'APPROVED_ADMIN',
      'REJECTED',
      'RETURN_CONFIRMED'
    )
  );

COMMIT;
