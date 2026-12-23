-- 014_protect_locked_records.sql
-- 013 protects the rows inside a locked assessment or session, but the locked parent itself
-- could still be deleted (taking its rows with it) or have its maximum changed.

CREATE OR REPLACE FUNCTION guard_locked_parent() RETURNS trigger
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

  -- Only assessments have the UPDATE trigger below.
  IF OLD.status = 'LOCKED' AND
     (NEW.max_marks, NEW.course_offering_id) IS DISTINCT FROM (OLD.max_marks, OLD.course_offering_id) THEN
    RAISE EXCEPTION 'A locked assessment cannot be changed' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assessments_protect_locked ON assessments;
CREATE TRIGGER trg_assessments_protect_locked
  BEFORE DELETE OR UPDATE OF max_marks, course_offering_id ON assessments
  FOR EACH ROW EXECUTE FUNCTION guard_locked_parent();

DROP TRIGGER IF EXISTS trg_sessions_protect_locked ON attendance_sessions;
CREATE TRIGGER trg_sessions_protect_locked
  BEFORE DELETE ON attendance_sessions
  FOR EACH ROW EXECUTE FUNCTION guard_locked_parent();
