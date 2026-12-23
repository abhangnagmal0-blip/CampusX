-- 013_security_and_integrity_hardening.sql
-- Hardens database security, data integrity, locked-record protection, audit immutability,
-- view RLS enforcement (security_invoker), and remaining tenant-table RLS policies.
-- Safe to apply alongside migrations 001-011 without breaking existing setup/seed scripts.

-- ---------------------------------------------------------------------------
-- 1. Pin search_path on existing helper/trigger functions and harden UUID helper
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION set_updated_at() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION current_app_institution_id() RETURNS uuid
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public, pg_catalog
AS $$
DECLARE
  raw text := NULLIF(current_setting('app.current_institution_id', true), '');
BEGIN
  IF raw IS NULL THEN
    RETURN NULL;
  END IF;
  RETURN raw::uuid;
EXCEPTION WHEN invalid_text_representation THEN
  -- Malformed tenant setting must fail closed (never match rows or crash silently).
  RETURN '00000000-0000-0000-0000-000000000000'::uuid;
END;
$$;

-- ---------------------------------------------------------------------------
-- 2. Email outbox: composite tenant FK for notification_id + OTP redaction flag
-- ---------------------------------------------------------------------------
ALTER TABLE email_outbox
  ADD COLUMN IF NOT EXISTS redact_after_send boolean NOT NULL DEFAULT false;

ALTER TABLE email_outbox
  DROP CONSTRAINT IF EXISTS email_outbox_notification_id_fkey;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'fk_email_outbox_notification_tenant'
  ) THEN
    ALTER TABLE email_outbox
      ADD CONSTRAINT fk_email_outbox_notification_tenant
      FOREIGN KEY (institution_id, notification_id)
      REFERENCES notifications (institution_id, id);
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 3. Additional data-integrity & URL/path hygiene constraints
-- ---------------------------------------------------------------------------
DO $$
BEGIN
  -- Prevent self-approval on correction_requests and keep decided_at aligned with status
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_correction_no_self_approval') THEN
    ALTER TABLE correction_requests
      ADD CONSTRAINT chk_correction_no_self_approval
      CHECK (decided_by IS NULL OR decided_by <> requested_by);
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_correction_decided_at') THEN
    ALTER TABLE correction_requests
      ADD CONSTRAINT chk_correction_decided_at
      CHECK ((status = 'PENDING') = (decided_at IS NULL));
  END IF;

  -- Keep student_achievements.verified_at aligned with verification_status
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_achievement_verified_at') THEN
    ALTER TABLE student_achievements
      ADD CONSTRAINT chk_achievement_verified_at
      CHECK ((verification_status = 'SELF_DECLARED') = (verified_at IS NULL));
  END IF;

  -- Keep student_enrollments.end_date aligned with status
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_enrollment_end_date_status') THEN
    ALTER TABLE student_enrollments
      ADD CONSTRAINT chk_enrollment_end_date_status
      CHECK ((status = 'ACTIVE') = (end_date IS NULL));
  END IF;

  -- Safe storage keys and reasonable file size cap (100 MB)
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_file_assets_storage_key') THEN
    ALTER TABLE file_assets
      ADD CONSTRAINT chk_file_assets_storage_key
      CHECK (
        btrim(storage_key) <> ''
        AND storage_key NOT LIKE '/%'
        AND storage_key NOT LIKE '%..%'
        AND storage_key NOT LIKE '%\%'
      );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_file_assets_max_size') THEN
    ALTER TABLE file_assets
      ADD CONSTRAINT chk_file_assets_max_size
      CHECK (size_bytes <= 104857600);
  END IF;

  -- Restrict external URL columns to http/https schemes (prevents javascript: XSS links)
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_student_github_url_scheme') THEN
    ALTER TABLE student_profiles
      ADD CONSTRAINT chk_student_github_url_scheme
      CHECK (github_url IS NULL OR github_url ~* '^https?://');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_event_registration_url_scheme') THEN
    ALTER TABLE events
      ADD CONSTRAINT chk_event_registration_url_scheme
      CHECK (registration_url IS NULL OR registration_url ~* '^https?://');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'chk_achievement_proof_url_scheme') THEN
    ALTER TABLE student_achievements
      ADD CONSTRAINT chk_achievement_proof_url_scheme
      CHECK (proof_url IS NULL OR proof_url ~* '^https?://');
  END IF;
END $$;

-- ---------------------------------------------------------------------------
-- 4. Fix marks max_marks trigger (cover assessment_id / institution_id updates
--    and acquire FOR SHARE lock to avoid race with max_marks reduction)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION enforce_marks_within_max() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  max_m numeric;
BEGIN
  IF NEW.marks_obtained IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT max_marks INTO max_m
  FROM assessments
  WHERE id = NEW.assessment_id
    AND institution_id = NEW.institution_id
  FOR SHARE;

  IF max_m IS NULL THEN
    RAISE EXCEPTION 'Assessment % not found for institution %', NEW.assessment_id, NEW.institution_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  IF NEW.marks_obtained < 0 OR NEW.marks_obtained > max_m THEN
    RAISE EXCEPTION 'marks_obtained % is outside 0..% for this assessment', NEW.marks_obtained, max_m
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_marks_within_max ON marks;
CREATE TRIGGER trg_marks_within_max
  BEFORE INSERT OR UPDATE OF marks_obtained, assessment_id, institution_id ON marks
  FOR EACH ROW EXECUTE FUNCTION enforce_marks_within_max();

CREATE OR REPLACE FUNCTION prevent_invalid_max_marks_reduction() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  highest_mark numeric;
BEGIN
  IF NEW.max_marks < OLD.max_marks THEN
    SELECT max(marks_obtained) INTO highest_mark
    FROM marks
    WHERE institution_id = NEW.institution_id
      AND assessment_id = NEW.id;

    IF highest_mark IS NOT NULL AND highest_mark > NEW.max_marks THEN
      RAISE EXCEPTION 'Cannot lower max_marks to % because existing mark % exceeds it', NEW.max_marks, highest_mark
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- Keep assessments.locked_at synchronized when locking/unlocking an assessment
CREATE OR REPLACE FUNCTION sync_assessment_locked_at() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  IF NEW.status = 'LOCKED' AND NEW.locked_at IS NULL THEN
    NEW.locked_at = now();
  ELSIF NEW.status = 'OPEN' THEN
    NEW.locked_at = NULL;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_assessments_sync_locked_at ON assessments;
CREATE TRIGGER trg_assessments_sync_locked_at
  BEFORE INSERT OR UPDATE OF status, locked_at ON assessments
  FOR EACH ROW EXECUTE FUNCTION sync_assessment_locked_at();

-- ---------------------------------------------------------------------------
-- 5. Lock & cross-offering consistency triggers
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION assert_enrollment_in_offering(
  p_institution_id uuid,
  p_offering_id uuid,
  p_enrollment_id uuid
) RETURNS void
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_type text;
  v_section_id uuid;
  v_ok boolean := false;
BEGIN
  SELECT offering_type, class_section_id INTO v_type, v_section_id
  FROM course_offerings
  WHERE institution_id = p_institution_id AND id = p_offering_id;

  IF v_type = 'CLASS' THEN
    SELECT EXISTS (
      SELECT 1 FROM student_enrollments
      WHERE institution_id = p_institution_id
        AND id = p_enrollment_id
        AND class_section_id = v_section_id
    ) INTO v_ok;
  ELSIF v_type = 'ROSTER' THEN
    SELECT EXISTS (
      SELECT 1 FROM course_offering_students
      WHERE institution_id = p_institution_id
        AND course_offering_id = p_offering_id
        AND enrollment_id = p_enrollment_id
    ) INTO v_ok;
  END IF;

  IF NOT v_ok THEN
    RAISE EXCEPTION 'Enrollment % does not belong to course offering %', p_enrollment_id, p_offering_id
      USING ERRCODE = 'check_violation';
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION guard_attendance_record() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_status text;
  v_offering_id uuid;
  v_session_id uuid := COALESCE(NEW.session_id, OLD.session_id);
  v_inst_id uuid := COALESCE(NEW.institution_id, OLD.institution_id);
  v_allow_locked boolean := COALESCE(current_setting('app.allow_locked_correction', true), '') = 'true';
BEGIN
  SELECT status, course_offering_id INTO v_status, v_offering_id
  FROM attendance_sessions
  WHERE institution_id = v_inst_id AND id = v_session_id;

  IF v_status IN ('LOCKED', 'CANCELLED') AND NOT v_allow_locked THEN
    RAISE EXCEPTION 'Cannot modify attendance records for a % session without an approved correction', v_status
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM assert_enrollment_in_offering(NEW.institution_id, v_offering_id, NEW.enrollment_id);
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_attendance_record ON attendance_records;
CREATE TRIGGER trg_guard_attendance_record
  BEFORE INSERT OR UPDATE OR DELETE ON attendance_records
  FOR EACH ROW EXECUTE FUNCTION guard_attendance_record();

CREATE OR REPLACE FUNCTION guard_mark_record() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_status text;
  v_offering_id uuid;
  v_assessment_id uuid := COALESCE(NEW.assessment_id, OLD.assessment_id);
  v_inst_id uuid := COALESCE(NEW.institution_id, OLD.institution_id);
  v_allow_locked boolean := COALESCE(current_setting('app.allow_locked_correction', true), '') = 'true';
BEGIN
  SELECT status, course_offering_id INTO v_status, v_offering_id
  FROM assessments
  WHERE institution_id = v_inst_id AND id = v_assessment_id;

  IF v_status = 'LOCKED' AND NOT v_allow_locked THEN
    RAISE EXCEPTION 'Cannot modify marks for a LOCKED assessment without an approved correction'
      USING ERRCODE = 'check_violation';
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    PERFORM assert_enrollment_in_offering(NEW.institution_id, v_offering_id, NEW.enrollment_id);
    RETURN NEW;
  END IF;
  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_mark_record ON marks;
CREATE TRIGGER trg_guard_mark_record
  BEFORE INSERT OR UPDATE OR DELETE ON marks
  FOR EACH ROW EXECUTE FUNCTION guard_mark_record();

CREATE OR REPLACE FUNCTION guard_submission_offering() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_offering_id uuid;
BEGIN
  SELECT course_offering_id INTO v_offering_id
  FROM assignments
  WHERE institution_id = NEW.institution_id AND id = NEW.assignment_id;

  PERFORM assert_enrollment_in_offering(NEW.institution_id, v_offering_id, NEW.enrollment_id);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_submission_offering ON submissions;
CREATE TRIGGER trg_guard_submission_offering
  BEFORE INSERT OR UPDATE OF assignment_id, enrollment_id, institution_id ON submissions
  FOR EACH ROW EXECUTE FUNCTION guard_submission_offering();

CREATE OR REPLACE FUNCTION guard_assessment_assignment_offering() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_assignment_offering uuid;
BEGIN
  IF NEW.assignment_id IS NULL THEN
    RETURN NEW;
  END IF;

  SELECT course_offering_id INTO v_assignment_offering
  FROM assignments
  WHERE institution_id = NEW.institution_id AND id = NEW.assignment_id;

  IF v_assignment_offering IS DISTINCT FROM NEW.course_offering_id THEN
    RAISE EXCEPTION 'Assessment assignment_id % belongs to a different course offering', NEW.assignment_id
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_assessment_assignment_offering ON assessments;
CREATE TRIGGER trg_guard_assessment_assignment_offering
  BEFORE INSERT OR UPDATE OF assignment_id, course_offering_id, institution_id ON assessments
  FOR EACH ROW EXECUTE FUNCTION guard_assessment_assignment_offering();

CREATE OR REPLACE FUNCTION guard_class_section_semester_no() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
DECLARE
  v_duration smallint;
BEGIN
  SELECT duration_semesters INTO v_duration
  FROM programs
  WHERE institution_id = NEW.institution_id AND id = NEW.program_id;

  IF v_duration IS NOT NULL AND NEW.semester_no > v_duration THEN
    RAISE EXCEPTION 'semester_no % exceeds program duration_semesters %', NEW.semester_no, v_duration
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_class_section_semester_no ON class_sections;
CREATE TRIGGER trg_guard_class_section_semester_no
  BEFORE INSERT OR UPDATE OF semester_no, program_id, institution_id ON class_sections
  FOR EACH ROW EXECUTE FUNCTION guard_class_section_semester_no();

-- ---------------------------------------------------------------------------
-- 6. Audit log immutability (append-only)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION prevent_audit_log_mutation() RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_catalog
AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only; % is not permitted', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_logs_immutable ON audit_logs;
CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION prevent_audit_log_mutation();

-- ---------------------------------------------------------------------------
-- 7. Views must respect caller RLS (PostgreSQL 15+ security_invoker)
-- ---------------------------------------------------------------------------
ALTER VIEW v_attendance_summary SET (security_invoker = true);
ALTER VIEW v_events SET (security_invoker = true);

-- ---------------------------------------------------------------------------
-- 8. Cover the remaining 5 tenant-related tables with RLS policies
--    (non-breaking when app.current_institution_id is unset; strictly scoped when set).
--    See database/scripts/setup_app_role.sql to create a non-owner campusx_app role
--    before enabling fail-closed RLS in production.
-- ---------------------------------------------------------------------------
ALTER TABLE institutions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_institutions ON institutions;
CREATE POLICY tenant_isolation_institutions ON institutions
  USING (current_app_institution_id() IS NULL OR id = current_app_institution_id())
  WITH CHECK (current_app_institution_id() IS NULL OR id = current_app_institution_id());

DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'institution_memberships',
    'institution_settings',
    'email_outbox'
  ]
  LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', tbl);
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation_%I ON %I', tbl, tbl);
    EXECUTE format(
      'CREATE POLICY tenant_isolation_%1$I ON %1$I
       USING (current_app_institution_id() IS NULL OR institution_id = current_app_institution_id())
       WITH CHECK (current_app_institution_id() IS NULL OR institution_id = current_app_institution_id())',
      tbl
    );
  END LOOP;
END $$;

ALTER TABLE membership_roles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS tenant_isolation_membership_roles ON membership_roles;
CREATE POLICY tenant_isolation_membership_roles ON membership_roles
  USING (
    current_app_institution_id() IS NULL
    OR EXISTS (
      SELECT 1 FROM institution_memberships m
      WHERE m.id = membership_roles.membership_id
        AND m.institution_id = current_app_institution_id()
    )
  )
  WITH CHECK (
    current_app_institution_id() IS NULL
    OR EXISTS (
      SELECT 1 FROM institution_memberships m
      WHERE m.id = membership_roles.membership_id
        AND m.institution_id = current_app_institution_id()
    )
  );
