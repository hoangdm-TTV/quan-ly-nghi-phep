-- Allow Sunday-only leave requests to be recorded without consuming leave balance.
ALTER TABLE public.leave_requests
  DROP CONSTRAINT IF EXISTS chk_leave_duration;

ALTER TABLE public.leave_requests
  ADD CONSTRAINT chk_leave_duration CHECK (duration_days >= 0);
