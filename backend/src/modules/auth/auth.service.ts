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
//   * Refresh tokens ROTATE atomically on every use. Re-using an old one is treated as theft and
//     signs the user out everywhere.
//   * OTPs: stored as HMAC, expire, allow only OTP_MAX_ATTEMPTS wrong guesses, single use,
//     and outbox bodies are redacted after delivery.
import { env } from '../../config/env';
import { pool, withTransaction, type Db } from '../../config/db';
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
const OTP_TTL_MIN: Record<OtpPurpose, number> = { LOGIN: 10, PASSWORD_RESET: 10, EMAIL_VERIFY: 24 * 60, INVITE: 72 * 60 };

const toPublicUser = (a: Actor): PublicUser => ({
  id: a.userId, email: a.email, fullName: a.fullName, institutionId: a.institutionId,
  membershipId: a.membershipId, roles: a.roles, mustChangePassword: a.mustChangePassword,
});

// A user may sign in only if the account, their membership, AND their institution are active.
const isEligible = (u: UserRow | null): u is UserRow & { membership_id: string; institution_id: string } =>
  !!u &&
  u.is_active &&
  u.membership_status === 'ACTIVE' &&
  u.institution_status === 'ACTIVE' &&
  !!u.membership_id &&
  !!u.institution_id;

// ---------------------------------------------------------------- sessions
async function startSession(
  u: UserRow & { membership_id: string },
  meta: SessionMeta,
  db: Db = pool,
): Promise<AuthResult> {
  const actor = await repo.getActor(db, u.membership_id, u.id);
  if (!actor || !actor.isActive || actor.membershipStatus !== 'ACTIVE' || actor.institutionStatus !== 'ACTIVE') {
    throw AppError.unauthorized('Account is not active');
  }

  const refreshToken = randomToken();
  const expires = new Date(Date.now() + env.REFRESH_TOKEN_TTL_DAYS * 86_400_000);
  await repo.insertSession(db, u.id, sha256Hex(refreshToken), expires, meta.userAgent, meta.ip);
  await repo.touchLastLogin(db, u.id);

  return { accessToken: signAccessToken(u.id, u.membership_id), refreshToken, user: toPublicUser(actor) };
}

// ---------------------------------------------------------------- OTP helpers
// Creates and emails a code. Locks the user row inside the transaction so concurrent
// requests cannot bypass the resend cooldown.
async function issueOtp(u: UserRow, purpose: OtpPurpose) {
  const code = generateOtp();
  const ttl = OTP_TTL_MIN[purpose];
  const sent = await withTransaction(async (tx) => {
    await repo.lockUserRow(tx, u.id);
    const last = await repo.latestOtpCreatedAt(tx, u.id, purpose);
    if (last && Date.now() - last.getTime() < env.OTP_RESEND_SECONDS * 1000) return false;

    await repo.replaceOtp(tx, u.id, purpose, hashOtp(u.id, purpose, code), new Date(Date.now() + ttl * 60_000));
    await queueEmail(tx, {
      to: u.email,
      institutionId: u.institution_id,
      redactAfterSend: true,
      ...otpEmail(purpose, u.full_name, code, ttl),
    });
    return true;
  });
  if (sent) flushOutboxSoon(); // send now, after the transaction has committed
}

// Verifies and consumes an OTP inside an existing transaction.
// Caller must COMMIT even when this returns false so the failed attempt counter is saved.
async function verifyOtpInTx(tx: Db, userId: string, purpose: OtpPurpose, code: string): Promise<boolean> {
  const otp = await repo.lockActiveOtp(tx, userId, purpose);
  if (!otp || otp.attempts >= env.OTP_MAX_ATTEMPTS) return false;
  const ok = safeEqualHex(otp.code_hash, hashOtp(userId, purpose, code));
  if (ok) await repo.consumeOtp(tx, otp.id);
  else await repo.bumpOtpAttempts(tx, otp.id);
  return ok;
}

// ---------------------------------------------------------------- login: password
export async function loginWithPassword(email: string, password: string, meta: SessionMeta): Promise<AuthResult> {
  const u = await repo.findUserByEmail(pool, email);
  // Always verify against SOME hash so timing does not reveal whether the email exists.
  const passwordOk = await verifyPassword(u?.password_hash ?? (await dummyPasswordHash()), password);
  if (!u?.password_hash || !passwordOk || !isEligible(u)) throw AppError.unauthorized('Invalid email or password');

  return withTransaction(async (tx) => {
    const result = await startSession(u, meta, tx);
    await writeAudit(tx, {
      institutionId: u.institution_id,
      actorMembershipId: u.membership_id,
      action: 'LOGIN_PASSWORD',
      entityType: 'user',
      entityId: u.id,
    });
    return result;
  });
}

// ---------------------------------------------------------------- login: email OTP
export async function requestLoginOtp(email: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (isEligible(u)) await issueOtp(u, 'LOGIN');
}

export async function loginWithOtp(email: string, code: string, meta: SessionMeta): Promise<AuthResult> {
  const u = await repo.findUserByEmail(pool, email);
  if (!isEligible(u)) throw AppError.unauthorized('Invalid or expired code');

  const result = await withTransaction(async (tx) => {
    const ok = await verifyOtpInTx(tx, u.id, 'LOGIN', code);
    if (!ok) return null; // commit the incremented attempts counter
    await tx.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [u.id]);
    const session = await startSession(u, meta, tx);
    await writeAudit(tx, {
      institutionId: u.institution_id,
      actorMembershipId: u.membership_id,
      action: 'LOGIN_OTP',
      entityType: 'user',
      entityId: u.id,
    });
    return session;
  });
  if (!result) throw AppError.unauthorized('Invalid or expired code');
  return result;
}

// ---------------------------------------------------------------- forgot / reset password
export async function requestPasswordReset(email: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (isEligible(u)) await issueOtp(u, 'PASSWORD_RESET');
}

export async function resetPassword(email: string, code: string, newPassword: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (!isEligible(u)) throw AppError.badRequest('Invalid or expired code');

  // Hash outside the DB transaction so we don't hold locks during Argon2id work.
  const newHash = await hashPassword(newPassword);
  const ok = await withTransaction(async (tx) => {
    const valid = await verifyOtpInTx(tx, u.id, 'PASSWORD_RESET', code);
    if (!valid) return false; // commit the incremented attempts counter
    await repo.setPassword(tx, u.id, newHash);
    await repo.revokeAllSessions(tx, u.id); // sign out every device
    await writeAudit(tx, {
      institutionId: u.institution_id,
      actorMembershipId: u.membership_id,
      action: 'PASSWORD_RESET',
      entityType: 'user',
      entityId: u.id,
    });
    await queueEmail(tx, { to: u.email, institutionId: u.institution_id, ...passwordChangedEmail(u.full_name) });
    return true;
  });
  if (!ok) throw AppError.badRequest('Invalid or expired code');
  flushOutboxSoon();
}

// ---------------------------------------------------------------- invited users set a password
export async function sendInvite(email: string) {
  const u = await repo.findUserByEmail(pool, email);
  if (u && u.is_active && u.membership_status === 'INVITED' && u.institution_status === 'ACTIVE') {
    await issueOtp(u, 'INVITE');
  }
}

export async function acceptInvite(email: string, code: string, password: string, meta: SessionMeta): Promise<AuthResult> {
  const u = await repo.findUserByEmail(pool, email);
  if (
    !u ||
    !u.is_active ||
    u.membership_status !== 'INVITED' ||
    u.institution_status !== 'ACTIVE' ||
    !u.membership_id ||
    !u.institution_id
  ) {
    throw AppError.badRequest('Invalid or expired code');
  }

  const hashed = await hashPassword(password);
  const result = await withTransaction(async (tx) => {
    const valid = await verifyOtpInTx(tx, u.id, 'INVITE', code);
    if (!valid) return null; // commit the incremented attempts counter
    await repo.setPassword(tx, u.id, hashed);
    await repo.activateMembership(tx, u.membership_id!);
    await writeAudit(tx, {
      institutionId: u.institution_id!,
      actorMembershipId: u.membership_id,
      action: 'INVITE_ACCEPTED',
      entityType: 'user',
      entityId: u.id,
    });
    return startSession({ ...u, membership_id: u.membership_id!, membership_status: 'ACTIVE' }, meta, tx);
  });
  if (!result) throw AppError.badRequest('Invalid or expired code');
  return result;
}

// ---------------------------------------------------------------- refresh / logout
export async function refreshSession(rawToken: string | undefined, meta: SessionMeta): Promise<AuthResult> {
  if (!rawToken) throw AppError.unauthorized('No session');
  const tokenHash = sha256Hex(rawToken);

  const outcome = await withTransaction(async (tx) => {
    const session = await repo.lockSessionByHash(tx, tokenHash);
    if (!session) return { ok: false as const, message: 'Invalid session' };

    const u = await repo.findUserById(tx, session.user_id);

    // A revoked token being used again means it was copied. Kill every session of that user.
    if (session.revoked_at) {
      await repo.revokeAllSessions(tx, session.user_id);
      if (u?.institution_id && u.membership_id) {
        await writeAudit(tx, {
          institutionId: u.institution_id,
          actorMembershipId: u.membership_id,
          action: 'REFRESH_REUSE_DETECTED',
          entityType: 'user',
          entityId: u.id,
        });
      }
      return { ok: false as const, message: 'Session expired, please sign in again' };
    }

    if (session.expires_at.getTime() < Date.now()) {
      return { ok: false as const, message: 'Session expired, please sign in again' };
    }

    if (!isEligible(u)) {
      return { ok: false as const, message: 'Account is not active' };
    }

    await repo.revokeSession(tx, session.id);
    const result = await startSession(u, meta, tx);
    return { ok: true as const, result };
  });

  // Throw AFTER commit so revokeAllSessions + audit log are persisted on token reuse.
  if (!outcome.ok) throw AppError.unauthorized(outcome.message);
  return outcome.result;
}

export async function logout(rawToken: string | undefined) {
  if (!rawToken) return;
  await withTransaction(async (tx) => {
    const session = await repo.lockSessionByHash(tx, sha256Hex(rawToken));
    if (!session) return;
    const revoked = await repo.revokeSession(tx, session.id);
    if (revoked) {
      const u = await repo.findUserById(tx, session.user_id);
      if (u?.institution_id && u.membership_id) {
        await writeAudit(tx, {
          institutionId: u.institution_id,
          actorMembershipId: u.membership_id,
          action: 'LOGOUT',
          entityType: 'user',
          entityId: u.id,
        });
      }
    }
  });
}

// ---------------------------------------------------------------- change password (logged in)
export async function changePassword(actor: Actor, currentPassword: string, newPassword: string, meta: SessionMeta): Promise<AuthResult> {
  if (currentPassword === newPassword) {
    throw AppError.badRequest('New password must be different from the current password');
  }
  const u = await repo.findUserById(pool, actor.userId);
  if (!u?.password_hash || !(await verifyPassword(u.password_hash, currentPassword))) {
    throw AppError.badRequest('Current password is incorrect');
  }
  const newHash = await hashPassword(newPassword);
  const result = await withTransaction(async (tx) => {
    await repo.setPassword(tx, actor.userId, newHash);
    await repo.revokeAllSessions(tx, actor.userId); // other devices are signed out
    await writeAudit(tx, {
      institutionId: actor.institutionId,
      actorMembershipId: actor.membershipId,
      action: 'PASSWORD_CHANGED',
      entityType: 'user',
      entityId: actor.userId,
    });
    await queueEmail(tx, { to: actor.email, institutionId: actor.institutionId, ...passwordChangedEmail(actor.fullName) });
    const fresh = await repo.findUserById(tx, actor.userId);
    return startSession(fresh as UserRow & { membership_id: string }, meta, tx); // this device stays signed in
  });
  flushOutboxSoon();
  return result;
}

export const toMe = toPublicUser;
