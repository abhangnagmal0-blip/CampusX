-- smoke_test.sql - proves the database rules really reject bad data.
-- Everything runs inside one transaction that is rolled back, so it leaves no data behind.
-- Run:  npm run test:db   (from the database folder)
BEGIN;
DO $$
DECLARE
  inst uuid; inst2 uuid; dept uuid; sec uuid; ay uuid; sem uuid; prog uuid;
  u1 uuid; u2 uuid; m_teacher uuid; m_student uuid; sp uuid; enr uuid;
  subj uuid; off uuid; sess uuid; asmt uuid; track uuid; track2 uuid;
  ok boolean;
BEGIN
  SELECT id INTO inst FROM institutions WHERE code='DEMO';
  SELECT id INTO dept FROM departments WHERE institution_id=inst;
  SELECT id, academic_year_id, semester_id, program_id INTO sec, ay, sem, prog
    FROM class_sections WHERE institution_id=inst AND semester_no=2 AND section_name='A';

  INSERT INTO users(email, full_name) VALUES ('t@x.com','Teacher') RETURNING id INTO u1;
  INSERT INTO users(email, full_name) VALUES ('s@x.com','Student') RETURNING id INTO u2;
  INSERT INTO institution_memberships(institution_id,user_id) VALUES (inst,u1) RETURNING id INTO m_teacher;
  INSERT INTO institution_memberships(institution_id,user_id) VALUES (inst,u2) RETURNING id INTO m_student;
  INSERT INTO student_profiles(institution_id,membership_id,admission_no) VALUES (inst,m_student,'A001') RETURNING id INTO sp;
  INSERT INTO student_enrollments(institution_id,student_profile_id,class_section_id,roll_number) VALUES (inst,sp,sec,'1') RETURNING id INTO enr;
  INSERT INTO subjects(institution_id,department_id,code,name) VALUES (inst,dept,'DBMS','Database Systems') RETURNING id INTO subj;
  INSERT INTO course_offerings(institution_id,class_section_id,subject_id,faculty_membership_id,academic_year_id,semester_id)
    VALUES (inst,sec,subj,m_teacher,ay,sem) RETURNING id INTO off;

  -- 1. Attendance: the first record works, a duplicate for the same lecture is rejected.
  INSERT INTO attendance_sessions(institution_id,course_offering_id,academic_year_id,semester_id,session_date,created_by)
    VALUES (inst,off,ay,sem,current_date,m_teacher) RETURNING id INTO sess;
  INSERT INTO attendance_records(institution_id,session_id,enrollment_id,status,marked_by) VALUES (inst,sess,enr,'PRESENT',m_teacher);
  ok := false;
  BEGIN
    INSERT INTO attendance_records(institution_id,session_id,enrollment_id,status,marked_by) VALUES (inst,sess,enr,'ABSENT',m_teacher);
  EXCEPTION WHEN unique_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: duplicate attendance was accepted'; END IF;
  RAISE NOTICE 'PASS duplicate attendance rejected';

  -- 2. Marks above the assessment maximum are rejected; valid marks are accepted.
  INSERT INTO assessments(institution_id,course_offering_id,academic_year_id,semester_id,title,assessment_type,max_marks,created_by)
    VALUES (inst,off,ay,sem,'CIE 1','CIE',20,m_teacher) RETURNING id INTO asmt;
  INSERT INTO marks(institution_id,assessment_id,enrollment_id,marks_obtained,entered_by) VALUES (inst,asmt,enr,18.5,m_teacher);
  ok := false;
  BEGIN
    UPDATE marks SET marks_obtained = 25 WHERE assessment_id = asmt;
  EXCEPTION WHEN check_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: marks above max were accepted'; END IF;
  RAISE NOTICE 'PASS marks above maximum rejected';

  -- 3. Attendance % view and the 75% rule (1 of 1 present = 100).
  PERFORM 1 FROM v_attendance_summary WHERE enrollment_id=enr AND attendance_percent=100.00;
  IF NOT FOUND THEN RAISE EXCEPTION 'FAIL: attendance view wrong'; END IF;
  RAISE NOTICE 'PASS attendance summary view';

  -- 4. Wrong academic year/term on a session is rejected (must match the offering).
  ok := false;
  BEGIN
    INSERT INTO attendance_sessions(institution_id,course_offering_id,academic_year_id,semester_id,session_date,created_by)
      SELECT inst,off,ay,s.id,current_date+1,m_teacher FROM semesters s WHERE s.id<>sem AND s.institution_id=inst LIMIT 1;
  EXCEPTION WHEN foreign_key_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: mismatched term accepted'; END IF;
  RAISE NOTICE 'PASS term mismatch rejected';

  -- 5. One minor track per student for the whole course.
  INSERT INTO minor_tracks(institution_id,program_id,name,code) VALUES (inst,prog,'Statistics','STAT') RETURNING id INTO track;
  INSERT INTO minor_tracks(institution_id,program_id,name,code) VALUES (inst,prog,'Economics','ECO') RETURNING id INTO track2;
  INSERT INTO student_minor_selections(institution_id,student_profile_id,minor_track_id) VALUES (inst,sp,track);
  ok := false;
  BEGIN
    INSERT INTO student_minor_selections(institution_id,student_profile_id,minor_track_id) VALUES (inst,sp,track2);
  EXCEPTION WHEN unique_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: second minor accepted'; END IF;
  RAISE NOTICE 'PASS one minor per student';

  -- 6. A MINOR subject needs a track; a MAJOR subject must not have one.
  ok := false;
  BEGIN
    INSERT INTO subjects(institution_id,department_id,code,name,subject_type) VALUES (inst,dept,'M1','Orphan minor','MINOR');
  EXCEPTION WHEN check_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: minor without track accepted'; END IF;
  RAISE NOTICE 'PASS minor needs a track';

  -- 7. Cross-college links are impossible: college 2 cannot use college 1's department.
  INSERT INTO institutions(name,code) VALUES ('Other College','OTHER') RETURNING id INTO inst2;
  ok := false;
  BEGIN
    INSERT INTO programs(institution_id,department_id,name,code) VALUES (inst2,dept,'X','X');
  EXCEPTION WHEN foreign_key_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: cross-college link accepted'; END IF;
  RAISE NOTICE 'PASS cross-college link rejected';

  -- 8. A student cannot have two ACTIVE enrolments.
  ok := false;
  BEGIN
    INSERT INTO student_enrollments(institution_id,student_profile_id,class_section_id,roll_number)
      SELECT inst,sp,id,'9' FROM class_sections WHERE institution_id=inst AND section_name='B' LIMIT 1;
  EXCEPTION WHEN unique_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: two active enrolments accepted'; END IF;
  RAISE NOTICE 'PASS one active enrolment';

  -- 9. Lowering assessments.max_marks below an existing mark is rejected.
  ok := false;
  BEGIN
    UPDATE assessments SET max_marks = 10 WHERE id = asmt;
  EXCEPTION WHEN check_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: max_marks lowered below existing mark'; END IF;
  RAISE NOTICE 'PASS max_marks reduction guard';

  -- 10. Changing marks.assessment_id to an assessment with lower max_marks is rejected.
  DECLARE
    asmt_small uuid;
    mark_id uuid;
    sec_b uuid;
    u_other uuid;
    m_other uuid;
    sp_other uuid;
    enr_other uuid;
    audit_id uuid;
    n_inst1 int;
    n_inst2 int;
    n_view2 int;
  BEGIN
    INSERT INTO assessments(institution_id,course_offering_id,academic_year_id,semester_id,title,assessment_type,max_marks,created_by)
      VALUES (inst,off,ay,sem,'Quiz Small','OTHER',10,m_teacher) RETURNING id INTO asmt_small;
    SELECT id INTO mark_id FROM marks WHERE assessment_id = asmt AND enrollment_id = enr;
    ok := false;
    BEGIN
      UPDATE marks SET assessment_id = asmt_small WHERE id = mark_id;
    EXCEPTION WHEN check_violation THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: marks moved to smaller max_marks assessment'; END IF;
    RAISE NOTICE 'PASS marks assessment_id max_marks guard';

    -- 11. Locking an assessment sets locked_at and blocks direct mark edits.
    UPDATE assessments SET status = 'LOCKED' WHERE id = asmt;
    PERFORM 1 FROM assessments WHERE id = asmt AND locked_at IS NOT NULL;
    IF NOT FOUND THEN RAISE EXCEPTION 'FAIL: locked_at not populated on lock'; END IF;
    ok := false;
    BEGIN
      UPDATE marks SET marks_obtained = 15 WHERE id = mark_id;
    EXCEPTION WHEN check_violation THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: locked assessment mark edit accepted'; END IF;
    RAISE NOTICE 'PASS locked assessment guard and locked_at sync';

    -- 12. Locking an attendance session blocks direct attendance edits.
    UPDATE attendance_sessions SET status = 'LOCKED', locked_at = now() WHERE id = sess;
    ok := false;
    BEGIN
      UPDATE attendance_records SET status = 'ABSENT' WHERE session_id = sess;
    EXCEPTION WHEN check_violation THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: locked attendance edit accepted'; END IF;
    RAISE NOTICE 'PASS locked attendance guard';

    -- 13. Student from another section cannot get attendance in this CLASS offering.
    SELECT id INTO sec_b FROM class_sections WHERE institution_id = inst AND semester_no = 2 AND section_name = 'B';
    INSERT INTO users(email, full_name) VALUES ('s2@x.com','Other Student') RETURNING id INTO u_other;
    INSERT INTO institution_memberships(institution_id,user_id) VALUES (inst,u_other) RETURNING id INTO m_other;
    INSERT INTO student_profiles(institution_id,membership_id,admission_no) VALUES (inst,m_other,'A002') RETURNING id INTO sp_other;
    INSERT INTO student_enrollments(institution_id,student_profile_id,class_section_id,roll_number) VALUES (inst,sp_other,sec_b,'1') RETURNING id INTO enr_other;
    ok := false;
    BEGIN
      PERFORM set_config('app.allow_locked_correction', 'true', true);
      INSERT INTO attendance_records(institution_id,session_id,enrollment_id,status,marked_by) VALUES (inst,sess,enr_other,'PRESENT',m_teacher);
    EXCEPTION WHEN check_violation THEN ok := true; END;
    PERFORM set_config('app.allow_locked_correction', '', true);
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: out-of-section attendance accepted'; END IF;
    RAISE NOTICE 'PASS enrollment belongs to offering guard';

    -- 14. correction_requests rejects self-approval.
    ok := false;
    BEGIN
      INSERT INTO correction_requests(institution_id,entity_type,entity_id,proposed_data,reason,status,requested_by,decided_by,decided_at)
        VALUES (inst,'MARK',mark_id,'{"marks_obtained":19}'::jsonb,'test','APPROVED',m_teacher,m_teacher,now());
    EXCEPTION WHEN check_violation THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: self-approved correction accepted'; END IF;
    RAISE NOTICE 'PASS correction self-approval rejected';

    -- 15. audit_logs is append-only (UPDATE and DELETE rejected).
    INSERT INTO audit_logs(institution_id,actor_membership_id,action,entity_type,entity_id)
      VALUES (inst,m_teacher,'TEST_ACTION','mark',mark_id) RETURNING id INTO audit_id;
    ok := false;
    BEGIN
      UPDATE audit_logs SET action = 'TAMPERED' WHERE id = audit_id;
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: audit_logs update accepted'; END IF;
    ok := false;
    BEGIN
      DELETE FROM audit_logs WHERE id = audit_id;
    EXCEPTION WHEN insufficient_privilege THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: audit_logs delete accepted'; END IF;
    RAISE NOTICE 'PASS audit_logs immutability';

    -- 16. Invalid URL scheme and path-traversal storage_key are rejected.
    ok := false;
    BEGIN
      UPDATE student_profiles SET github_url = 'javascript:alert(1)' WHERE id = sp;
    EXCEPTION WHEN check_violation THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: javascript URL accepted'; END IF;
    ok := false;
    BEGIN
      INSERT INTO file_assets(institution_id,storage_key,file_name,mime_type,size_bytes,uploaded_by)
        VALUES (inst,'../secret.pdf','secret.pdf','application/pdf',10,m_teacher);
    EXCEPTION WHEN check_violation THEN ok := true; END;
    IF NOT ok THEN RAISE EXCEPTION 'FAIL: traversal storage_key accepted'; END IF;
    RAISE NOTICE 'PASS URL scheme and storage_key guards';

    -- 17. RLS isolates tables and security_invoker views when running as a NOBYPASSRLS role.
    EXECUTE 'CREATE ROLE rls_smoke_reader NOLOGIN NOBYPASSRLS NOSUPERUSER';
    EXECUTE 'GRANT USAGE ON SCHEMA public TO rls_smoke_reader';
    EXECUTE 'GRANT SELECT ON departments, attendance_sessions, attendance_records, v_attendance_summary TO rls_smoke_reader';
    EXECUTE 'SET LOCAL ROLE rls_smoke_reader';
    PERFORM set_config('app.current_institution_id', inst::text, true);
    SELECT count(*) INTO n_inst1 FROM departments;
    PERFORM set_config('app.current_institution_id', inst2::text, true);
    SELECT count(*) INTO n_inst2 FROM departments;
    SELECT count(*) INTO n_view2 FROM v_attendance_summary;
    EXECUTE 'RESET ROLE';
    IF n_inst1 < 1 OR n_inst2 <> 0 OR n_view2 <> 0 THEN
      RAISE EXCEPTION 'FAIL: RLS isolation broken (inst1=%, inst2=%, view2=%)', n_inst1, n_inst2, n_view2;
    END IF;
    RAISE NOTICE 'PASS RLS tenant isolation on tables and views';
  END;
  -- 18. A locked assessment or session cannot be deleted, and its maximum cannot change.
  ok := false;
  BEGIN
    DELETE FROM assessments WHERE id = asmt;
  EXCEPTION WHEN check_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: locked assessment deleted'; END IF;
  ok := false;
  BEGIN
    DELETE FROM attendance_sessions WHERE id = sess;
  EXCEPTION WHEN check_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: locked session deleted'; END IF;
  ok := false;
  BEGIN
    UPDATE assessments SET max_marks = 100 WHERE id = asmt;
  EXCEPTION WHEN check_violation THEN ok := true; END;
  IF NOT ok THEN RAISE EXCEPTION 'FAIL: locked maximum changed'; END IF;
  RAISE NOTICE 'PASS locked records protected';
END $$;
ROLLBACK;
