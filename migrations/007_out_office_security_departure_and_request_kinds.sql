BEGIN;

ALTER TABLE public.users
  DROP CONSTRAINT IF EXISTS users_role_check;
ALTER TABLE public.users
  ADD CONSTRAINT users_role_check
  CHECK (role IN ('STAFF', 'TEAM_LEAD', 'MANAGER', 'ACCOUNTANT', 'ADMIN', 'DIRECTOR', 'SECURITY'));

ALTER TABLE public.out_office_requests
  ADD COLUMN IF NOT EXISTS actual_departure_at timestamp with time zone,
  ADD COLUMN IF NOT EXISTS departure_confirmed_by uuid REFERENCES public.users(id);

ALTER TABLE public.approval_history
  DROP CONSTRAINT IF EXISTS approval_history_action_check;
ALTER TABLE public.approval_history
  ADD CONSTRAINT approval_history_action_check
  CHECK (action IN ('APPROVED_LEAD', 'APPROVED_DIRECTOR', 'APPROVED_ADMIN', 'REJECTED', 'RETURN_CONFIRMED', 'DEPARTURE_CONFIRMED'));

ALTER TABLE public.out_office_requests
  ADD COLUMN IF NOT EXISTS request_kind varchar(30) NOT NULL DEFAULT 'OUTING';

ALTER TABLE public.out_office_requests
  DROP CONSTRAINT IF EXISTS out_office_requests_request_kind_check;
ALTER TABLE public.out_office_requests
  ADD CONSTRAINT out_office_requests_request_kind_check
  CHECK (request_kind IN ('OUTING', 'LATE_ARRIVAL', 'EARLY_DEPARTURE'));

ALTER TABLE public.out_office_requests
  DROP CONSTRAINT IF EXISTS out_office_requests_reason_type_check;
ALTER TABLE public.out_office_requests
  ADD CONSTRAINT out_office_requests_reason_type_check
  CHECK (reason_type IN ('WORK', 'PERSONAL', 'NOT_APPLICABLE'));

ALTER TABLE public.out_office_requests
  DROP CONSTRAINT IF EXISTS out_office_requests_status_check;
ALTER TABLE public.out_office_requests
  ADD CONSTRAINT out_office_requests_status_check
  CHECK (status IN ('PENDING', 'APPROVED', 'RECORDED', 'REJECTED', 'COMPLETED', 'CANCELLED'));

ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS start_day_part varchar(20) NOT NULL DEFAULT 'MORNING',
  ADD COLUMN IF NOT EXISTS end_day_part varchar(20) NOT NULL DEFAULT 'AFTERNOON';

ALTER TABLE public.leave_requests
  ADD COLUMN IF NOT EXISTS requires_director_approval boolean;

UPDATE public.leave_requests
   SET requires_director_approval = TRUE
 WHERE duration_days > 1
   AND requires_director_approval IS DISTINCT FROM TRUE;

UPDATE public.leave_requests
   SET requires_director_approval = FALSE
 WHERE requires_director_approval IS NULL;

ALTER TABLE public.leave_requests
  ALTER COLUMN requires_director_approval SET DEFAULT FALSE,
  ALTER COLUMN requires_director_approval SET NOT NULL;

UPDATE public.leave_requests
   SET start_day_part = CASE
         WHEN day_part = 'AFTERNOON' THEN 'AFTERNOON'
         ELSE 'MORNING'
       END,
       end_day_part = CASE
         WHEN day_part = 'MORNING' THEN 'MORNING'
         ELSE 'AFTERNOON'
       END
 WHERE (day_part = 'MORNING'
        AND start_day_part = 'MORNING'
        AND end_day_part = 'AFTERNOON')
    OR (day_part = 'AFTERNOON'
        AND start_day_part = 'MORNING'
        AND end_day_part = 'AFTERNOON');

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'leave_requests_start_day_part_check'
       AND conrelid = 'public.leave_requests'::regclass
  ) THEN
    ALTER TABLE public.leave_requests
      ADD CONSTRAINT leave_requests_start_day_part_check
      CHECK (start_day_part IN ('MORNING', 'AFTERNOON'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
     WHERE conname = 'leave_requests_end_day_part_check'
       AND conrelid = 'public.leave_requests'::regclass
  ) THEN
    ALTER TABLE public.leave_requests
      ADD CONSTRAINT leave_requests_end_day_part_check
      CHECK (end_day_part IN ('MORNING', 'AFTERNOON'));
  END IF;
END $$;

COMMIT;
