// scope.test.ts - role is not enough: a teacher must only reach THEIR students.
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { pool } from '../src/config/db';
import { canManageOffering, canViewStudent } from '../src/modules/access/scope.service';
import { getActor } from '../src/modules/auth/auth.repository';
import { cleanup, createUser, institutionId } from './helpers';

let ids: Record<string, string> = {};
const actorOf = async (u: { membershipId: string; userId: string }) => (await getActor(pool, u.membershipId, u.userId))!;

beforeAll(async () => {
  await cleanup();
  const inst = await institutionId();
  const dept = (await pool.query(`SELECT id FROM departments WHERE institution_id = $1 AND code = 'CA'`, [inst])).rows[0].id;
  const secs = (await pool.query(
    `SELECT id, section_name, academic_year_id, semester_id FROM class_sections
     WHERE institution_id = $1 AND semester_no = 2 ORDER BY section_name`, [inst])).rows;
  const [secA, secB] = secs;

  const teacherA = await createUser({ role: 'TEACHER' });
  const teacherB = await createUser({ role: 'TEACHER' });
  const hod = await createUser({ role: 'HOD' });
  const admin = await createUser({ role: 'ADMIN' });
  const studentA = await createUser({ role: 'STUDENT' });
  const studentB = await createUser({ role: 'STUDENT' });

  await pool.query(`INSERT INTO department_hod_assignments (institution_id, department_id, membership_id, start_date)
                    SELECT $1, $2, $3, current_date WHERE NOT EXISTS
                    (SELECT 1 FROM department_hod_assignments WHERE institution_id = $1 AND department_id = $2 AND end_date IS NULL)`,
    [inst, dept, hod.membershipId]);
  // If the demo seed already created a current HOD, give our test HOD the role by replacing temporarily.
  const currentHod = await pool.query(`SELECT membership_id FROM department_hod_assignments WHERE institution_id = $1 AND department_id = $2 AND end_date IS NULL`, [inst, dept]);
  if (currentHod.rows[0].membership_id !== hod.membershipId) {
    await pool.query(`UPDATE department_hod_assignments SET end_date = current_date WHERE institution_id = $1 AND department_id = $2 AND end_date IS NULL`, [inst, dept]);
    await pool.query(`INSERT INTO department_hod_assignments (institution_id, department_id, membership_id, start_date) VALUES ($1, $2, $3, current_date)`, [inst, dept, hod.membershipId]);
    ids.restoreHod = currentHod.rows[0].membership_id;
  }

  const spA = (await pool.query(`INSERT INTO student_profiles (institution_id, membership_id, admission_no) VALUES ($1, $2, 'TST-A1') RETURNING id`, [inst, studentA.membershipId])).rows[0].id;
  const spB = (await pool.query(`INSERT INTO student_profiles (institution_id, membership_id, admission_no) VALUES ($1, $2, 'TST-B1') RETURNING id`, [inst, studentB.membershipId])).rows[0].id;
  const enrA = (await pool.query(`INSERT INTO student_enrollments (institution_id, student_profile_id, class_section_id, roll_number) VALUES ($1, $2, $3, 'TST1') RETURNING id`, [inst, spA, secA.id])).rows[0].id;
  await pool.query(`INSERT INTO student_enrollments (institution_id, student_profile_id, class_section_id, roll_number) VALUES ($1, $2, $3, 'TST1')`, [inst, spB, secB.id]);

  const subj = (await pool.query(`INSERT INTO subjects (institution_id, department_id, code, name) VALUES ($1, $2, 'TST-S1', 'Scope test') RETURNING id`, [inst, dept])).rows[0].id;
  const offA = (await pool.query(
    `INSERT INTO course_offerings (institution_id, class_section_id, subject_id, faculty_membership_id, academic_year_id, semester_id)
     VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`,
    [inst, secA.id, subj, teacherA.membershipId, secA.academic_year_id, secA.semester_id])).rows[0].id;

  ids = { ...ids, teacherA: '', spA, spB, offA, enrA };
  Object.assign(globalThis, { __t: { teacherA, teacherB, hod, admin, studentA, studentB } });
});

afterAll(async () => {
  if (ids.restoreHod) {
    const inst = await institutionId();
    await pool.query(`DELETE FROM department_hod_assignments WHERE institution_id = $1 AND membership_id IN
      (SELECT m.id FROM institution_memberships m JOIN users u ON u.id = m.user_id WHERE u.email LIKE 'test+%@campusx.test')`, [inst]);
    await pool.query(`UPDATE department_hod_assignments SET end_date = NULL
      WHERE id = (SELECT id FROM department_hod_assignments WHERE membership_id = $1 ORDER BY end_date DESC NULLS FIRST, created_at DESC LIMIT 1)`, [ids.restoreHod]);
  }
  await cleanup();
  await pool.end();
});

const t = () => (globalThis as any).__t;

describe('canViewStudent', () => {
  it('teacher sees students of the division they teach, not other divisions', async () => {
    const a = await actorOf(t().teacherA);
    expect(await canViewStudent(a, ids.spA)).toBe(true);
    expect(await canViewStudent(a, ids.spB)).toBe(false);
  });
  it('a teacher with no classes sees nobody', async () => {
    const b = await actorOf(t().teacherB);
    expect(await canViewStudent(b, ids.spA)).toBe(false);
  });
  it('HOD sees students in their department; admin sees everyone', async () => {
    expect(await canViewStudent(await actorOf(t().hod), ids.spA)).toBe(true);
    expect(await canViewStudent(await actorOf(t().hod), ids.spB)).toBe(true);
    expect(await canViewStudent(await actorOf(t().admin), ids.spB)).toBe(true);
  });
  it('a student sees only their own profile', async () => {
    const s = await actorOf(t().studentA);
    expect(await canViewStudent(s, ids.spA)).toBe(true);
    expect(await canViewStudent(s, ids.spB)).toBe(false);
  });
});

describe('canManageOffering', () => {
  it('only the assigned teacher, the HOD and admin can manage it', async () => {
    expect(await canManageOffering(await actorOf(t().teacherA), ids.offA)).toBe(true);
    expect(await canManageOffering(await actorOf(t().teacherB), ids.offA)).toBe(false);
    expect(await canManageOffering(await actorOf(t().hod), ids.offA)).toBe(true);
    expect(await canManageOffering(await actorOf(t().admin), ids.offA)).toBe(true);
    expect(await canManageOffering(await actorOf(t().studentA), ids.offA)).toBe(false);
  });

  it('blocks ADMIN, TEACHER, and HOD from managing inactive offerings', async () => {
    await pool.query('UPDATE course_offerings SET is_active = false WHERE id = $1', [ids.offA]);
    try {
      expect(await canManageOffering(await actorOf(t().teacherA), ids.offA)).toBe(false);
      expect(await canManageOffering(await actorOf(t().hod), ids.offA)).toBe(false);
      expect(await canManageOffering(await actorOf(t().admin), ids.offA)).toBe(false);
    } finally {
      await pool.query('UPDATE course_offerings SET is_active = true WHERE id = $1', [ids.offA]);
    }
  });
});
