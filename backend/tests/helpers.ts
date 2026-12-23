// helpers.ts - test fixtures. Every test user has an email like test+...@campusx.test,
// so cleanup() can remove exactly the rows the tests created and nothing else.
import crypto from 'node:crypto';
import { pool } from '../src/config/db';
import { env } from '../src/config/env';
import { hashPassword } from '../src/lib/crypto';
import type { Role } from '../src/modules/access/actor';

export const PASSWORD = 'Str0ng!Passw0rd';
const LIKE = 'test+%@campusx.test';

export const testEmail = (tag: string) => `test+${tag}-${crypto.randomBytes(4).toString('hex')}@campusx.test`;

export async function institutionId(): Promise<string> {
  return (await pool.query('SELECT id FROM institutions WHERE code = $1', [env.DEFAULT_INSTITUTION_CODE])).rows[0].id;
}

export interface TestUser { userId: string; membershipId: string; email: string }

export async function createUser(opts: {
  role?: Role; email?: string; password?: string | null; membershipStatus?: string; isActive?: boolean;
} = {}): Promise<TestUser> {
  const inst = await institutionId();
  const email = opts.email ?? testEmail('u');
  const hash = opts.password === null ? null : await hashPassword(opts.password ?? PASSWORD);
  const u = await pool.query(
    `INSERT INTO users (email, full_name, password_hash, is_active) VALUES ($1, 'Test User', $2, $3) RETURNING id`,
    [email, hash, opts.isActive ?? true]);
  const m = await pool.query(
    `INSERT INTO institution_memberships (institution_id, user_id, status) VALUES ($1, $2, $3) RETURNING id`,
    [inst, u.rows[0].id, opts.membershipStatus ?? 'ACTIVE']);
  await pool.query(
    `INSERT INTO membership_roles (membership_id, role_id) SELECT $1, id FROM roles WHERE code = $2`,
    [m.rows[0].id, opts.role ?? 'STUDENT']);
  return { userId: u.rows[0].id, membershipId: m.rows[0].id, email };
}

// The OTP is only ever sent by email, so tests read it from the outbox.
export async function latestOtp(email: string): Promise<string> {
  const r = await pool.query(
    'SELECT body_text FROM email_outbox WHERE to_email = $1 ORDER BY created_at DESC LIMIT 1', [email]);
  const match = r.rows[0]?.body_text.match(/\b(\d{6})\b/);
  if (!match) throw new Error(`No OTP email found for ${email}`);
  return match[1];
}

export const countEmails = async (email: string) =>
  Number((await pool.query('SELECT count(*) FROM email_outbox WHERE to_email = $1', [email])).rows[0].count);

// Pretend the last OTP was requested a while ago, so the "resend limit" does not block the test.
export async function ageOtps(email: string) {
  await pool.query(
    `UPDATE otp_codes SET created_at = now() - interval '5 minutes'
     WHERE user_id = (SELECT id FROM users WHERE email = $1)`, [email]);
}

export async function cleanup() {
  const M = `(SELECT m.id FROM institution_memberships m JOIN users u ON u.id = m.user_id WHERE u.email LIKE '${LIKE}')`;
  const SP = `(SELECT id FROM student_profiles WHERE membership_id IN ${M})`;

  // audit_logs is append-only (protected by trg_audit_logs_immutable). Only test cleanup
  // running as the schema owner temporarily disables the trigger inside a transaction.
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('ALTER TABLE audit_logs DISABLE TRIGGER trg_audit_logs_immutable');
    await client.query(`DELETE FROM audit_logs WHERE actor_membership_id IN ${M}`);
    await client.query('ALTER TABLE audit_logs ENABLE TRIGGER trg_audit_logs_immutable');
    await client.query('COMMIT');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }

  await pool.query(`DELETE FROM course_offering_students WHERE enrollment_id IN (SELECT id FROM student_enrollments WHERE student_profile_id IN ${SP})`);
  await pool.query(`DELETE FROM course_offerings WHERE faculty_membership_id IN ${M}`);
  await pool.query(`DELETE FROM subjects WHERE code LIKE 'TST-%'`);
  await pool.query(`DELETE FROM student_enrollments WHERE student_profile_id IN ${SP}`);
  await pool.query(`DELETE FROM student_profiles WHERE membership_id IN ${M}`);
  await pool.query(`DELETE FROM faculty_profiles WHERE membership_id IN ${M}`);
  await pool.query(`DELETE FROM department_hod_assignments WHERE membership_id IN ${M}`);
  await pool.query(`DELETE FROM email_outbox WHERE to_email LIKE '${LIKE}'`);
  await pool.query(`DELETE FROM institution_memberships WHERE user_id IN (SELECT id FROM users WHERE email LIKE '${LIKE}')`);
  await pool.query(`DELETE FROM users WHERE email LIKE '${LIKE}'`);
}
