-- TL-01: Trưởng nhóm có thể phụ trách nhiều team.
-- users.team_id vẫn là team nhân viên thuộc về; team_leads là các team người đó phụ trách.
BEGIN;

CREATE TABLE IF NOT EXISTS public.team_leads (
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  team_id uuid NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  created_at timestamp with time zone NOT NULL DEFAULT NOW(),
  PRIMARY KEY (user_id, team_id)
);

CREATE INDEX IF NOT EXISTS idx_team_leads_team ON public.team_leads (team_id);

-- Chuyển dữ liệu cũ: Trưởng nhóm hiện tại phụ trách team mình đang thuộc.
INSERT INTO public.team_leads (user_id, team_id)
SELECT id, team_id
  FROM public.users
 WHERE team_id IS NOT NULL
   AND 'TEAM_LEAD' = ANY(roles)
ON CONFLICT DO NOTHING;

COMMIT;
