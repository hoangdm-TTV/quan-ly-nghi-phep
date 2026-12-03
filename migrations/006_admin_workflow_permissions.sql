-- Allow ADMIN approvals to be recorded distinctly in workflow history.
BEGIN;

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

ALTER TABLE public.request_signatures
  DROP CONSTRAINT IF EXISTS request_signatures_signer_role_check;

ALTER TABLE public.request_signatures
  ADD CONSTRAINT request_signatures_signer_role_check
  CHECK (signer_role IN ('APPLICANT', 'LEAD', 'DIRECTOR', 'ADMIN'));

COMMIT;
