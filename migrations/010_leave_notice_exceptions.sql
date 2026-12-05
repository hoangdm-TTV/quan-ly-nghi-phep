BEGIN;

CREATE TABLE public.leave_notice_exceptions (
  id uuid PRIMARY KEY DEFAULT public.gen_random_uuid(),
  employee_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  leave_start_date date NOT NULL,
  granted_by uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reason text NOT NULL CHECK (char_length(btrim(reason)) BETWEEN 5 AND 1000),
  created_at timestamp with time zone NOT NULL DEFAULT NOW(),
  expires_at timestamp with time zone NOT NULL,
  used_at timestamp with time zone,
  used_request_id uuid REFERENCES public.leave_requests(id) ON DELETE SET NULL,
  CONSTRAINT leave_notice_exceptions_expiry_check
    CHECK (expires_at > created_at)
);

CREATE UNIQUE INDEX leave_notice_exceptions_one_unused_grant
  ON public.leave_notice_exceptions (employee_id, leave_start_date)
  WHERE used_at IS NULL;

CREATE INDEX leave_notice_exceptions_available_idx
  ON public.leave_notice_exceptions (employee_id, leave_start_date, expires_at)
  WHERE used_at IS NULL;

COMMIT;
