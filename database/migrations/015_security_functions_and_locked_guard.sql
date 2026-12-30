-- 015_security_functions_and_locked_guard.sql
-- Cherry-picked security hardening from PR #1:
--   1. Pins search_path = public, pg_catalog on existing functions (clears Supabase
--      function_search_path_mutable security advisor warnings).
--   2. Prevents deleting a LOCKED assessment or attendance session, or changing a
--      LOCKED assessment's max_marks / course_offering_id.

ALTER FUNCTION public.set_updated_at() SET search_path = public, pg_catalog;
ALTER FUNCTION public.attach_updated_at_triggers() SET search_path = public, pg_catalog;
ALTER FUNCTION public.enforce_marks_within_max() SET search_path = public, pg_catalog;
ALTER FUNCTION public.prevent_invalid_max_marks_reduction() SET search_path = public, pg_catalog;
ALTER FUNCTION public.current_app_institution_id() SET search_path = public, pg_catalog;

CREATE OR REPLACE FUNCTION public.guard_locked_parent() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'LOCKED' THEN
      RAISE EXCEPTION 'A locked record in % cannot be deleted', TG_TABLE_NAME
        USING ERRCODE = 'check_violation';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'LOCKED' AND
     (NEW.max_marks, NEW.course_offering_id) IS DISTINCT FROM (OLD.max_marks, OLD.course_offering_id) THEN
    RAISE EXCEPTION 'A locked assessment cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assessments_protect_locked ON public.assessments;
CREATE TRIGGER trg_assessments_protect_locked
  BEFORE DELETE OR UPDATE OF max_marks, course_offering_id ON public.assessments
  FOR EACH ROW EXECUTE FUNCTION public.guard_locked_parent();

DROP TRIGGER IF EXISTS trg_sessions_protect_locked ON public.attendance_sessions;
CREATE TRIGGER trg_sessions_protect_locked
  BEFORE DELETE ON public.attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION public.guard_locked_parent();
