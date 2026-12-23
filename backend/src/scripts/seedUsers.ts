// seedUsers.ts - creates the first accounts so you can log in.
//   npm run seed:admin   -> only the Admin from SEED_ADMIN_* in .env
//   npm run seed:demo    -> Admin + a demo HOD, Teacher and Student (development only)
// Safe to run again: existing users are updated, never duplicated.
// After the first login, Admin creates real users from the app (stage 4).
import { env } from '../config/env';
import { pool, withTransaction } from '../config/db';
import { hashPassword } from '../lib/crypto';
import type { Role } from '../modules/access/actor';
import type { PoolClient } from 'pg';

const DEMO_PASSWORD = 'Demo@12345';

async function upsertUser(
  tx: PoolClient,
  inst: string,
  email: string,
  name: string,
  password: string,
  role: Role,
  resetPasswords: boolean,
) {
  const hashed = await hashPassword(password);
  const u = await tx.query(
    resetPasswords
      ? `INSERT INTO users (email, full_name, password_hash, email_verified_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name, password_hash = EXCLUDED.password_hash
         RETURNING id`
      : `INSERT INTO users (email, full_name, password_hash, email_verified_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (email) DO UPDATE SET full_name = EXCLUDED.full_name
         RETURNING id`,
    [email, name, hashed],
  );
  const userId: string = u.rows[0].id;
  const m = await tx.query(
    resetPasswords
      ? `INSERT INTO institution_memberships (institution_id, user_id, status) VALUES ($1, $2, 'ACTIVE')
         ON CONFLICT (institution_id, user_id) DO UPDATE SET status = 'ACTIVE'
         RETURNING id`
      : `INSERT INTO institution_memberships (institution_id, user_id, status) VALUES ($1, $2, 'ACTIVE')
         ON CONFLICT (institution_id, user_id) DO UPDATE SET user_id = EXCLUDED.user_id
         RETURNING id`,
    [inst, userId],
  );
  const membershipId: string = m.rows[0].id;
  await tx.query(
    `INSERT INTO membership_roles (membership_id, role_id) SELECT $1, id FROM roles WHERE code = $2
     ON CONFLICT (membership_id, role_id) DO NOTHING`,
    [membershipId, role],
  );
  return membershipId;
}

async function main() {
  const demo = process.argv.includes('--demo');
  const resetPasswords = process.argv.includes('--reset-passwords');
  if (demo && env.NODE_ENV === 'production') throw new Error('Demo users must never be created in production.');
  if (!env.SEED_ADMIN_EMAIL || !env.SEED_ADMIN_PASSWORD) throw new Error('Set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env');

  await withTransaction(async (tx) => {
    const inst = (await tx.query('SELECT id FROM institutions WHERE code = $1', [env.DEFAULT_INSTITUTION_CODE])).rows[0]?.id;
    if (!inst) throw new Error(`Institution ${env.DEFAULT_INSTITUTION_CODE} not found. Run the database setup first.`);

    await upsertUser(tx, inst, env.SEED_ADMIN_EMAIL!, env.SEED_ADMIN_NAME, env.SEED_ADMIN_PASSWORD!, 'ADMIN', resetPasswords);
    console.log(`Admin ready: ${env.SEED_ADMIN_EMAIL}`);
    if (!demo) return;

    const dept = (await tx.query(`SELECT id FROM departments WHERE institution_id = $1 AND code = 'CA'`, [inst])).rows[0].id;
    const section = (await tx.query(
      `SELECT id FROM class_sections WHERE institution_id = $1 AND semester_no = 2 AND section_name = 'A'`, [inst])).rows[0].id;

    // HOD (also a faculty member) of Computer Applications
    const hod = await upsertUser(tx, inst, 'hod@campusx.local', 'Demo HOD', DEMO_PASSWORD, 'HOD', resetPasswords);
    await tx.query(`INSERT INTO faculty_profiles (institution_id, membership_id, staff_code, department_id)
                    VALUES ($1, $2, 'HOD001', $3) ON CONFLICT (institution_id, membership_id) DO NOTHING`, [inst, hod, dept]);
    await tx.query(`INSERT INTO department_hod_assignments (institution_id, department_id, membership_id, start_date)
                    SELECT $1, $2, $3, current_date
                    WHERE NOT EXISTS (SELECT 1 FROM department_hod_assignments WHERE institution_id = $1 AND department_id = $2 AND end_date IS NULL)`,
      [inst, dept, hod]);

    const teacher = await upsertUser(tx, inst, 'teacher@campusx.local', 'Demo Teacher', DEMO_PASSWORD, 'TEACHER', resetPasswords);
    await tx.query(`INSERT INTO faculty_profiles (institution_id, membership_id, staff_code, department_id)
                    VALUES ($1, $2, 'T001', $3) ON CONFLICT (institution_id, membership_id) DO NOTHING`, [inst, teacher, dept]);

    const student = await upsertUser(tx, inst, 'student@campusx.local', 'Demo Student', DEMO_PASSWORD, 'STUDENT', resetPasswords);
    const sp = await tx.query(`INSERT INTO student_profiles (institution_id, membership_id, admission_no)
                    VALUES ($1, $2, 'DEMO001') ON CONFLICT (institution_id, membership_id) DO UPDATE SET admission_no = student_profiles.admission_no
                    RETURNING id`, [inst, student]);
    await tx.query(`INSERT INTO student_enrollments (institution_id, student_profile_id, class_section_id, roll_number)
                    SELECT $1, $2, $3, '1'
                    WHERE NOT EXISTS (SELECT 1 FROM student_enrollments WHERE institution_id = $1 AND student_profile_id = $2 AND status = 'ACTIVE')`,
      [inst, sp.rows[0].id, section]);
    console.log(`Demo users ready (password for all three: ${DEMO_PASSWORD}): hod@, teacher@, student@campusx.local`);
  });
}

main()
  .catch((err) => { console.error(err.message); process.exitCode = 1; })
  .finally(() => pool.end());
