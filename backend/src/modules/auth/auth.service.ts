// auth.service.ts - the business rules of authentication. No HTTP and no SQL here:
// controllers call this, and this calls the repository.
//
// Login methods supported:
//   1. email + password
//   2. email + one-time code (OTP) sent to the inbox
// Plus: forgot password (email OTP), invite activation, change password, refresh, logout.
//
// Security behaviours worth knowing:
//   * "Unknown email" and "wrong password" give the SAME error and take similar time.
//   * Forgot-password and OTP-request always answer "ok", so nobody can discover which emails exist.
//   * Refresh tokens ROTATE on every use. Re-using an old one is treated as theft and signs
//     the user out everywhere.
//   * OTPs: stored as HMAC, expire, allow only OTP_MAX_ATTEMPTS wrong guesses, single use.
import { env } from '../../config/env';
import { pool, withTransaction } from '../../config/db';
import { AppError } from '../../lib/errors';
import {
  dummyPasswordHash, generateOtp, hashOtp, hashPassword, randomToken, safeEqualHex, sha256Hex, verifyPassword,
} from '../../lib/crypto';
import * as repo from './auth.repository';
import type { OtpPurpose, UserRow } from './auth.repository';
import { signAccessToken } from './token.service';
import { writeAudit } from '../audit/audit.service';
import { flushOutboxSoon, queueEmail } from '../notifications/email.service';
import { otpEmail, passwordChangedEmail } from '../notifications/email.templates';
import type { Actor } from '../access/actor';

export interface SessionMeta { userAgent?: string; ip?: string }

export interface PublicUser {
  id: string; email: string; fullName: string; institutionId: string; membershipId: string;
  roles: Actor['roles']; mustChangePassword: boolean;
}

export interface AuthResult { accessToken: string; refreshToken: string; user: PublicUser }

// How long each kind of code stays valid (minutes).
const OTP_TTL_MIN: Record<OtpPurpose, number> = {
  LOGIN: 10,
  SIGNUP: 10,
  PASSWORD_RESET: 10,
  EMAIL_VERIFY: 24 * 60,
  INVITE: 72 * 60,
};

const toPublicUser = (a: Actor): PublicUser => ({
  id: a.userId, email: a.email, fullName: a.fullName, institutionId: a.institutionId,
  membershipId: a.membershipId, roles: a.roles, mustChangePassword: a.mustChangePassword,
});

// A user may sign in only if the account AND their college membership are active.
const isEligible = (u: UserRow | null): u is UserRow & { membership_id: string; institution_id: string } =>
  !!u && u.is_active && u.membership_status === 'ACTIVE' && !!u.membership_id && !!u.institution_id;

// ---------------------------------------------------------------- sessions
async function startSession(u: UserRow & { membership_id: string }, meta: SessionMeta): Promise<AuthResult> {
  const actor = await repo.getActor(pool, u.membership_id, u.id);
  if (!actor) throw AppError.unauthorized();

  const refreshToken = randomToken();
  const expires = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await repo.insertSession(pool, u.id, sha256Hex(refreshToken), expires, meta.userAgent, meta.ip);
  await repo.touchLastLogin(pool, u.id);

  return { accessToken: signAccessToken(u.id, u.membership_id), refreshToken, user: toPublicUser(actor) };
}

// ---------------------------------------------------------------- OTP helpers
// Creates and emails a code. Silently does nothing if one was sent very recently
// (stops people using this endpoint to spam someone's inbox).
async function issueOtp(u: UserRow, purpose: OtpPurpose) {
  const last = await repo.latestOtpCreatedAt(pool, u.id, purpose);
  if (last && Date.now() - last.getTime() < env.OTP_RESEND_SECONDS * 1000) return;

  const code = generateOtp();
  const ttl = OTP_TTL_MIN[purpose];
  await withTransaction(async (tx) => {
    await repo.replaceOtp(tx, u.id, purpose, hashOtp(u.id, purpose, code), new Date(Date.now() + ttl * 60_000));
    await queueEmail(tx, { to: u.email, institutionId: u.institution_id, ...otpEmail(purpose, u.full_name, code, ttl) });
  });
  await flushOutboxSoon(); // send now, after the transaction has committed
}

// Checks a submitted code. Returns true once, then the code is spent.
async function verifyOtp(userId: string, purpose: OtpPurpose, code: string): Promise<boolean> {
  return withTransaction(async (tx) => {
    const otp = await repo.lockActiveOtp(tx, userId, purpose);
    if (!otp || otp.attempts >= env.OTP_MAX_ATTEMPTS) return false;
    const ok = safeEqualHex(otp.code_hash, hashOtp(userId, purpose, code));
    if (ok) await repo.consumeOtp(tx, otp.id);
    else await repo.bumpOtpAttempts(tx, otp.id);
    return ok; // the attempt counter is saved even when the guess is wrong
  });
}

// ---------------------------------------------------------------- login: password
export async function loginWithPassword(email: string, password: string, meta: SessionMeta): Promise<AuthResult> {
  const u = await repo.findUserByEmail(pool, email);
  // Always verify against SOME hash so timing does not reveal whether the email exists.
  const passwordOk = await verifyPassword(u?.password_hash ?? (await dummyPasswordHash()), password);
  if (!u?.password_hash || !passwordOk || !isEligible(u)) throw AppError.unauthorized('Invalid email or password');
  return startSession(u, meta);
}

// ---------------------------------------------------------------- login: email OTP
export async function requestLoginOtp(email: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (isEligible(u)) await issueOtp(u, 'LOGIN');
}

export async function loginWithOtp(email: string, code: string, meta: SessionMeta): Promise<AuthResult> {
  const u = await repo.findUserByEmail(pool, email);
  if (!isEligible(u) || !(await verifyOtp(u.id, 'LOGIN', code))) {
    throw AppError.unauthorized('Invalid or expired code');
  }
  await pool.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [u.id]);
  return startSession(u, meta);
}

// ---------------------------------------------------------------- forgot / reset password
export async function requestPasswordReset(email: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (isEligible(u)) await issueOtp(u, 'PASSWORD_RESET');
}

export async function resetPassword(email: string, code: string, newPassword: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (!isEligible(u) || !(await verifyOtp(u.id, 'PASSWORD_RESET', code))) {
    throw AppError.badRequest('Invalid or expired code');
  }
  const newHash = await hashPassword(newPassword);
  await withTransaction(async (tx) => {
    await repo.setPassword(tx, u.id, newHash);
    await repo.revokeAllSessions(tx, u.id); // sign out every device
    await writeAudit(tx, { institutionId: u.institution_id, actorMembershipId: u.membership_id,
      action: 'PASSWORD_RESET', entityType: 'user', entityId: u.id });
    await queueEmail(tx, { to: u.email, institutionId: u.institution_id, ...passwordChangedEmail(u.full_name) });
  });
  await flushOutboxSoon();
}

// ---------------------------------------------------------------- invited users set a password
// Used by the Admin "add user / import" feature (stage 4): the account exists with no password
// and status INVITED. sendInvite emails a code; acceptInvite sets the password and activates it.
export async function sendInvite(email: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (u && u.is_active && u.membership_status === 'INVITED') await issueOtp(u, 'INVITE');
}

export async function acceptInvite(email: string, code: string, password: string, meta: SessionMeta): Promise<AuthResult> {
  const u = await repo.findUserByEmail(pool, email);
  if (!u || !u.is_active || u.membership_status !== 'INVITED' || !u.membership_id || !u.institution_id ||
      !(await verifyOtp(u.id, 'INVITE', code))) {
    throw AppError.badRequest('Invalid or expired code');
  }
  const hashed = await hashPassword(password);
  await withTransaction(async (tx) => {
    await repo.setPassword(tx, u.id, hashed);
    await repo.activateMembership(tx, u.membership_id!);
    await writeAudit(tx, { institutionId: u.institution_id!, actorMembershipId: u.membership_id,
      action: 'INVITE_ACCEPTED', entityType: 'user', entityId: u.id });
  });
  return startSession({ ...u, membership_id: u.membership_id, membership_status: 'ACTIVE' }, meta);
}

// ---------------------------------------------------------------- refresh / logout
export async function refreshSession(rawToken: string | undefined, meta: SessionMeta): Promise<AuthResult> {
  if (!rawToken) throw AppError.unauthorized('No session');
  const session = await repo.findSessionByHash(pool, sha256Hex(rawToken));
  if (!session) throw AppError.unauthorized('Invalid session');

  // A revoked token being used again means it was copied. Kill every session of that user.
  if (session.revoked_at) {
    await repo.revokeAllSessions(pool, session.user_id);
    throw AppError.unauthorized('Session expired, please sign in again');
  }
  if (session.expires_at.getTime() < Date.now()) throw AppError.unauthorized('Session expired, please sign in again');

  const u = await repo.findUserById(pool, session.user_id);
  if (!isEligible(u)) throw AppError.unauthorized('Account is not active');

  // Rotate: revoke the used token, issue a new one. If another request already did so, refuse.
  if (!(await repo.revokeSession(pool, session.id))) throw AppError.unauthorized('Session expired, please sign in again');
  return startSession(u, meta);
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  const session = await repo.findSessionByHash(pool, sha256Hex(rawToken));
  if (session) await repo.revokeSession(pool, session.id);
}

// ---------------------------------------------------------------- change password (logged in)
export async function changePassword(actor: Actor, currentPassword: string, newPassword: string, meta: SessionMeta): Promise<AuthResult> {
  const u = await repo.findUserById(pool, actor.userId);
  if (!u?.password_hash || !(await verifyPassword(u.password_hash, currentPassword))) {
    throw AppError.badRequest('Current password is incorrect');
  }
  const newHash = await hashPassword(newPassword);
  await withTransaction(async (tx) => {
    await repo.setPassword(tx, actor.userId, newHash);
    await repo.revokeAllSessions(tx, actor.userId); // other devices are signed out
    await writeAudit(tx, { institutionId: actor.institutionId, actorMembershipId: actor.membershipId,
      action: 'PASSWORD_CHANGED', entityType: 'user', entityId: actor.userId });
    await queueEmail(tx, { to: actor.email, institutionId: actor.institutionId, ...passwordChangedEmail(actor.fullName) });
  });
  await flushOutboxSoon();
  const fresh = await repo.findUserById(pool, actor.userId);
  return startSession(fresh as UserRow & { membership_id: string }, meta); // this device stays signed in
}

export const toMe = toPublicUser;
