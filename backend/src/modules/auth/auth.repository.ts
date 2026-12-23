// auth.repository.ts - ALL SQL for authentication lives here. Services call these functions
// and never write SQL themselves, which keeps business rules and queries separate.
import type { Db } from '../../config/db';
import type { Actor, Role } from '../access/actor';

export interface UserRow {
  id: string;
  email: string;
  full_name: string;
  password_hash: string | null;
  is_active: boolean;
  must_change_password: boolean;
  email_verified_at: Date | null;
  membership_id: string | null;
  institution_id: string | null;
  membership_status: string | null;
  institution_status: string | null;
}

// A user plus their main membership. A user could belong to several colleges in future;
// for the one-college MVP we use the ACTIVE one (oldest first).
const USER_SELECT = `
  SELECT u.id, u.email, u.full_name, u.password_hash, u.is_active, u.must_change_password,
         u.email_verified_at,
         m.id AS membership_id, m.institution_id, m.status AS membership_status,
         m.institution_status
  FROM users u
  LEFT JOIN LATERAL (
    SELECT im.id, im.institution_id, im.status, i.status AS institution_status
    FROM institution_memberships im
    JOIN institutions i ON i.id = im.institution_id
    WHERE im.user_id = u.id
    ORDER BY (im.status = 'ACTIVE' AND i.status = 'ACTIVE') DESC, (im.status = 'ACTIVE') DESC, im.created_at ASC
    LIMIT 1
  ) m ON true`;

export async function findUserByEmail(db: Db, email: string): Promise<UserRow | null> {
  const r = await db.query(`${USER_SELECT} WHERE u.email = $1`, [email]); // email column is case-insensitive (citext)
  return r.rows[0] ?? null;
}

export async function findUserById(db: Db, id: string): Promise<UserRow | null> {
  const r = await db.query(`${USER_SELECT} WHERE u.id = $1`, [id]);
  return r.rows[0] ?? null;
}

// Loads the "actor" for a request: user + membership + roles, in one query.
export async function getActor(db: Db, membershipId: string, userId: string): Promise<Actor | null> {
  const r = await db.query(
    `SELECT u.id AS user_id, u.email, u.full_name, u.is_active, u.must_change_password,
            m.id AS membership_id, m.institution_id, m.status AS membership_status,
            i.status AS institution_status,
            COALESCE(array_agg(ro.code) FILTER (WHERE ro.code IS NOT NULL), '{}') AS roles
     FROM institution_memberships m
     JOIN institutions i ON i.id = m.institution_id
     JOIN users u ON u.id = m.user_id
     LEFT JOIN membership_roles mr ON mr.membership_id = m.id
     LEFT JOIN roles ro ON ro.id = mr.role_id
     WHERE m.id = $1 AND u.id = $2
     GROUP BY u.id, m.id, i.status`,
    [membershipId, userId],
  );
  const row = r.rows[0];
  if (!row) return null;
  return {
    userId: row.user_id,
    membershipId: row.membership_id,
    institutionId: row.institution_id,
    email: row.email,
    fullName: row.full_name,
    roles: row.roles as Role[],
    isActive: row.is_active,
    membershipStatus: row.membership_status,
    institutionStatus: row.institution_status,
    mustChangePassword: row.must_change_password,
  };
}

export async function touchLastLogin(db: Db, userId: string) {
  await db.query('UPDATE users SET last_login_at = now() WHERE id = $1', [userId]);
}

export async function setPassword(db: Db, userId: string, passwordHash: string) {
  // Proving control of the inbox (reset / invite) also verifies the email address.
  await db.query(
    `UPDATE users SET password_hash = $2, must_change_password = false,
                      email_verified_at = COALESCE(email_verified_at, now())
     WHERE id = $1`,
    [userId, passwordHash],
  );
}

export async function activateMembership(db: Db, membershipId: string) {
  await db.query(`UPDATE institution_memberships SET status = 'ACTIVE' WHERE id = $1`, [membershipId]);
}

// ---------------------------------------------------------------- OTP codes
export type OtpPurpose = 'LOGIN' | 'PASSWORD_RESET' | 'EMAIL_VERIFY' | 'INVITE';

export interface OtpRow { id: string; code_hash: string; attempts: number }

export async function lockUserRow(db: Db, userId: string) {
  await db.query('SELECT id FROM users WHERE id = $1 FOR UPDATE', [userId]);
}

export async function latestOtpCreatedAt(db: Db, userId: string, purpose: OtpPurpose): Promise<Date | null> {
  const r = await db.query(
    `SELECT created_at FROM otp_codes WHERE user_id = $1 AND purpose = $2 ORDER BY created_at DESC LIMIT 1`,
    [userId, purpose],
  );
  return r.rows[0]?.created_at ?? null;
}

// Only the newest code is valid: issuing a new one cancels the older ones.
export async function replaceOtp(db: Db, userId: string, purpose: OtpPurpose, codeHash: string, expiresAt: Date) {
  await db.query(
    `UPDATE otp_codes SET consumed_at = now() WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL`,
    [userId, purpose],
  );
  await db.query(
    `INSERT INTO otp_codes (user_id, purpose, code_hash, expires_at) VALUES ($1, $2, $3, $4)`,
    [userId, purpose, codeHash, expiresAt],
  );
}

// FOR UPDATE locks the row so two simultaneous guesses cannot both slip past the attempt limit.
export async function lockActiveOtp(db: Db, userId: string, purpose: OtpPurpose): Promise<OtpRow | null> {
  const r = await db.query(
    `SELECT id, code_hash, attempts FROM otp_codes
     WHERE user_id = $1 AND purpose = $2 AND consumed_at IS NULL AND expires_at > now()
     ORDER BY created_at DESC LIMIT 1 FOR UPDATE`,
    [userId, purpose],
  );
  return r.rows[0] ?? null;
}

export async function consumeOtp(db: Db, id: string) {
  await db.query('UPDATE otp_codes SET consumed_at = now() WHERE id = $1', [id]);
}

export async function bumpOtpAttempts(db: Db, id: string) {
  await db.query('UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1', [id]);
}

// ---------------------------------------------------------------- refresh sessions
export interface SessionRow { id: string; user_id: string; expires_at: Date; revoked_at: Date | null }

export async function insertSession(
  db: Db, userId: string, tokenHash: string, expiresAt: Date, userAgent?: string, ip?: string,
) {
  await db.query(
    `INSERT INTO refresh_sessions (user_id, token_hash, expires_at, user_agent, ip_address)
     VALUES ($1, $2, $3, $4, $5)`,
    [userId, tokenHash, expiresAt, userAgent?.slice(0, 300) ?? null, ip ?? null],
  );
}

export async function findSessionByHash(db: Db, tokenHash: string): Promise<SessionRow | null> {
  const r = await db.query(
    'SELECT id, user_id, expires_at, revoked_at FROM refresh_sessions WHERE token_hash = $1',
    [tokenHash],
  );
  return r.rows[0] ?? null;
}

export async function lockSessionByHash(db: Db, tokenHash: string): Promise<SessionRow | null> {
  const r = await db.query(
    'SELECT id, user_id, expires_at, revoked_at FROM refresh_sessions WHERE token_hash = $1 FOR UPDATE',
    [tokenHash],
  );
  return r.rows[0] ?? null;
}

// Returns true only if THIS call revoked it (guards against two requests rotating one token).
export async function revokeSession(db: Db, id: string): Promise<boolean> {
  const r = await db.query(
    'UPDATE refresh_sessions SET revoked_at = now() WHERE id = $1 AND revoked_at IS NULL', [id],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function revokeAllSessions(db: Db, userId: string) {
  await db.query('UPDATE refresh_sessions SET revoked_at = now() WHERE user_id = $1 AND revoked_at IS NULL', [userId]);
}
