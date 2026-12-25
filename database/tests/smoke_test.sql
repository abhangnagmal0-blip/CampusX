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
  INSERT INTO student_enrollments(institution_id,student_profile_id,class_section_id,roll_number) VALUES (inst,sp,sec,'SMOKE-1') RETURNING id INTO enr;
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

  -- 10. Non-superuser campusx_app cannot read another college's data when RLS tenant is set.
  PERFORM set_config('app.current_institution_id', '00000000-0000-0000-0000-000000000001', true);
  EXECUTE 'SET LOCAL ROLE campusx_app';
  IF EXISTS (SELECT 1 FROM subjects WHERE institution_id = inst) THEN
    RAISE EXCEPTION 'FAIL: RLS leaked subjects across tenants';
  END IF;
  IF EXISTS (SELECT 1 FROM institution_memberships WHERE institution_id = inst) THEN
    RAISE EXCEPTION 'FAIL: RLS leaked institution_memberships across tenants';
  END IF;
  IF EXISTS (SELECT 1 FROM v_attendance_summary WHERE enrollment_id = enr) THEN
    RAISE EXCEPTION 'FAIL: RLS leaked v_attendance_summary across tenants';
  END IF;
  EXECUTE 'RESET ROLE';
  PERFORM set_config('app.current_institution_id', '', true);
  RAISE NOTICE 'PASS RLS tenant isolation (tables + views)';
END $$;
ROLLBACK;
