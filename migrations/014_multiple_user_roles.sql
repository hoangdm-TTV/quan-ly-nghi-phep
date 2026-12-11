BEGIN;

ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS roles character varying(20)[]
  NOT NULL DEFAULT ARRAY[]::character varying(20)[];

UPDATE public.users
   SET roles = ARRAY[role]::character varying(20)[]
 WHERE cardinality(roles) = 0;

CREATE OR REPLACE FUNCTION public.sync_user_roles()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.roles IS NULL OR cardinality(NEW.roles) = 0 THEN
    NEW.roles := ARRAY[NEW.role]::character varying(20)[];
  ELSIF NOT (NEW.role = ANY(NEW.roles)) THEN
    NEW.roles := array_append(NEW.roles, NEW.role);
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER users_sync_roles_before_write
  BEFORE INSERT OR UPDATE OF role, roles ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_user_roles();

ALTER TABLE public.users
  ADD CONSTRAINT users_roles_valid_check
  CHECK (
    cardinality(roles) > 0
    AND role = ANY(roles)
    AND roles <@ ARRAY[
      'STAFF',
      'TEAM_LEAD',
      'MANAGER',
      'ACCOUNTANT',
      'ADMIN',
      'DIRECTOR',
      'SECURITY'
    ]::character varying(20)[]
  );

COMMIT;
