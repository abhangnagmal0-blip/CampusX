// auth.test.ts - exercises the real API against the real database (no mocks).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';
import { pool } from '../src/config/db';
import { PASSWORD, ageOtps, cleanup, countEmails, createUser, latestOtp, testEmail } from './helpers';

const app = createApp();
const api = '/api/v1/auth';
const cookieOf = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[])[0].split(';')[0];

beforeAll(cleanup);
afterAll(async () => { await cleanup(); await pool.end(); });

describe('password login', () => {
  it('signs in with the right password and returns roles', async () => {
    const u = await createUser({ role: 'TEACHER' });
    const res = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    expect(res.status).toBe(200);
    expect(res.body.accessToken).toBeTruthy();
    expect(res.body.user.roles).toEqual(['TEACHER']);
    expect(res.headers['set-cookie'][0]).toMatch(/HttpOnly/i); // refresh token is not readable by scripts
    expect(JSON.stringify(res.body)).not.toMatch(/argon2|password_hash|passwordHash/i); // no hash leaks
  });

  it('treats email case-insensitively', async () => {
    const u = await createUser();
    const res = await request(app).post(`${api}/login`).send({ email: u.email.toUpperCase(), password: PASSWORD });
    expect(res.status).toBe(200);
  });

  it('gives the same error for a wrong password and an unknown email', async () => {
    const u = await createUser();
    const wrong = await request(app).post(`${api}/login`).send({ email: u.email, password: 'WrongPassword1' });
    const unknown = await request(app).post(`${api}/login`).send({ email: testEmail('none'), password: 'WrongPassword1' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('refuses deactivated users and users who have not accepted their invite', async () => {
    const off = await createUser({ isActive: false });
    const invited = await createUser({ membershipStatus: 'INVITED' });
    expect((await request(app).post(`${api}/login`).send({ email: off.email, password: PASSWORD })).status).toBe(401);
    expect((await request(app).post(`${api}/login`).send({ email: invited.email, password: PASSWORD })).status).toBe(401);
  });

  it('rejects malformed input with field details', async () => {
    const res = await request(app).post(`${api}/login`).send({ email: 'not-an-email' });
    expect(res.status).toBe(400);
    expect(res.body.error.details.length).toBeGreaterThan(0);
  });
});

describe('email OTP login', () => {
  it('signs in with the emailed code, and the code works only once', async () => {
    const u = await createUser();
    await request(app).post(`${api}/otp/request`).send({ email: u.email }).expect(200);
    const code = await latestOtp(u.email);
    const ok = await request(app).post(`${api}/otp/verify`).send({ email: u.email, code });
    expect(ok.status).toBe(200);
    expect(ok.body.accessToken).toBeTruthy();
    const again = await request(app).post(`${api}/otp/verify`).send({ email: u.email, code });
    expect(again.status).toBe(401);
  });

  it('answers the same for unknown emails and sends nothing', async () => {
    const email = testEmail('ghost');
    const res = await request(app).post(`${api}/otp/request`).send({ email });
    expect(res.status).toBe(200);
    expect(await countEmails(email)).toBe(0);
  });

  it('locks a code after too many wrong guesses, even if the right code follows', async () => {
    const u = await createUser();
    await request(app).post(`${api}/otp/request`).send({ email: u.email });
    const code = await latestOtp(u.email);
    const wrong = code === '000000' ? '111111' : '000000';
    for (let i = 0; i < 5; i++) {
      expect((await request(app).post(`${api}/otp/verify`).send({ email: u.email, code: wrong })).status).toBe(401);
    }
    expect((await request(app).post(`${api}/otp/verify`).send({ email: u.email, code })).status).toBe(401);
  });

  it('does not send a second email inside the resend window', async () => {
    const u = await createUser();
    await request(app).post(`${api}/otp/request`).send({ email: u.email });
    await request(app).post(`${api}/otp/request`).send({ email: u.email });
    expect(await countEmails(u.email)).toBe(1);
  });
});

describe('forgot and reset password', () => {
  it('resets with an emailed code, signs out other devices, and the old password stops working', async () => {
    const u = await createUser();
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    const oldCookie = cookieOf(login);

    await request(app).post(`${api}/forgot-password`).send({ email: u.email }).expect(200);
    const code = await latestOtp(u.email);
    const newPassword = 'Brand-New-Pass-77';
    await request(app).post(`${api}/reset-password`).send({ email: u.email, code, newPassword }).expect(200);

    expect((await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD })).status).toBe(401);
    expect((await request(app).post(`${api}/login`).send({ email: u.email, password: newPassword })).status).toBe(200);
    // the session created before the reset is dead
    expect((await request(app).post(`${api}/refresh`).set('Cookie', oldCookie)).status).toBe(401);
    // the reset was recorded in the audit log
    const audit = await pool.query(`SELECT 1 FROM audit_logs WHERE action = 'PASSWORD_RESET' AND actor_membership_id = $1`, [u.membershipId]);
    expect(audit.rowCount).toBe(1);
  });

  it('rejects a wrong code and weak new passwords', async () => {
    const u = await createUser();
    await request(app).post(`${api}/forgot-password`).send({ email: u.email });
    const code = await latestOtp(u.email);
    const wrong = code === '123456' ? '654321' : '123456';
    expect((await request(app).post(`${api}/reset-password`).send({ email: u.email, code: wrong, newPassword: 'Another-Good-Pass1' })).status).toBe(400);
    expect((await request(app).post(`${api}/reset-password`).send({ email: u.email, code, newPassword: 'short' })).status).toBe(400);
    expect((await request(app).post(`${api}/reset-password`).send({ email: u.email, code, newPassword: 'password1' })).status).toBe(400);
  });
});

describe('invite activation', () => {
  it('lets an invited user set a password, activates the account and signs them in', async () => {
    const u = await createUser({ password: null, membershipStatus: 'INVITED' });
    const { sendInvite } = await import('../src/modules/auth/auth.service');
    await sendInvite(u.email);
    const code = await latestOtp(u.email);
    const res = await request(app).post(`${api}/accept-invite`).send({ email: u.email, code, password: 'My-First-Password-9' });
    expect(res.status).toBe(200);
    expect(res.body.user.mustChangePassword).toBe(false);
    expect((await request(app).post(`${api}/login`).send({ email: u.email, password: 'My-First-Password-9' })).status).toBe(200);
  });
});

describe('sessions: refresh, rotation, logout', () => {
  it('rotates the refresh token and treats re-use of an old one as theft', async () => {
    const u = await createUser();
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    const c1 = cookieOf(login);

    const r1 = await request(app).post(`${api}/refresh`).set('Cookie', c1);
    expect(r1.status).toBe(200);
    const c2 = cookieOf(r1);
    expect(c2).not.toBe(c1);

    // old token used again -> refused AND every session of the user is revoked
    expect((await request(app).post(`${api}/refresh`).set('Cookie', c1)).status).toBe(401);
    expect((await request(app).post(`${api}/refresh`).set('Cookie', c2)).status).toBe(401);
  });

  it('logout revokes the session', async () => {
    const u = await createUser();
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    const c = cookieOf(login);
    await request(app).post(`${api}/logout`).set('Cookie', c).expect(200);
    expect((await request(app).post(`${api}/refresh`).set('Cookie', c)).status).toBe(401);
  });

  it('changes password: needs the current one, keeps this device signed in', async () => {
    const u = await createUser();
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    const token = login.body.accessToken;
    const bad = await request(app).post(`${api}/change-password`).set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: 'nope-nope-nope', newPassword: 'Changed-Pass-123' });
    expect(bad.status).toBe(400);
    const good = await request(app).post(`${api}/change-password`).set('Authorization', `Bearer ${token}`)
      .send({ currentPassword: PASSWORD, newPassword: 'Changed-Pass-123' });
    expect(good.status).toBe(200);
    expect(good.body.accessToken).toBeTruthy();
  });
});

describe('RBAC and access tokens', () => {
  it('requires a valid token', async () => {
    expect((await request(app).get(`${api}/me`)).status).toBe(401);
    expect((await request(app).get(`${api}/me`).set('Authorization', 'Bearer garbage')).status).toBe(401);
  });

  it('allows ADMIN and blocks STUDENT on an admin-only route', async () => {
    const admin = await createUser({ role: 'ADMIN' });
    const student = await createUser({ role: 'STUDENT' });
    const a = await request(app).post(`${api}/login`).send({ email: admin.email, password: PASSWORD });
    const s = await request(app).post(`${api}/login`).send({ email: student.email, password: PASSWORD });
    expect((await request(app).get('/api/v1/admin/ping').set('Authorization', `Bearer ${a.body.accessToken}`)).status).toBe(200);
    expect((await request(app).get('/api/v1/admin/ping').set('Authorization', `Bearer ${s.body.accessToken}`)).status).toBe(403);
  });

  it('stops honouring a token as soon as the user is deactivated', async () => {
    const u = await createUser({ role: 'ADMIN' });
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    const token = login.body.accessToken;
    expect((await request(app).get(`${api}/me`).set('Authorization', `Bearer ${token}`)).status).toBe(200);
    await pool.query('UPDATE users SET is_active = false WHERE id = $1', [u.userId]);
    expect((await request(app).get(`${api}/me`).set('Authorization', `Bearer ${token}`)).status).toBe(401);
  });

  it('forces a password change when the account is flagged', async () => {
    const u = await createUser({ role: 'ADMIN' });
    await pool.query('UPDATE users SET must_change_password = true WHERE id = $1', [u.userId]);
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    const t = `Bearer ${login.body.accessToken}`;
    const blocked = await request(app).get('/api/v1/admin/ping').set('Authorization', t);
    expect(blocked.status).toBe(403);
    expect(blocked.body.error.code).toBe('PASSWORD_CHANGE_REQUIRED');
    expect((await request(app).get(`${api}/me`).set('Authorization', t)).status).toBe(200);
  });

  it('rejects suspended institutions on login, refresh, and existing access tokens', async () => {
    const inst = (await pool.query(`SELECT id FROM institutions WHERE code = 'DEMO'`)).rows[0].id;
    const u = await createUser({ role: 'ADMIN' });
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    expect(login.status).toBe(200);
    const cookie = cookieOf(login);
    const token = login.body.accessToken;

    await pool.query(`UPDATE institutions SET status = 'SUSPENDED' WHERE id = $1`, [inst]);
    try {
      expect((await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD })).status).toBe(401);
      expect((await request(app).post(`${api}/refresh`).set('Cookie', cookie)).status).toBe(401);
      expect((await request(app).get(`${api}/me`).set('Authorization', `Bearer ${token}`)).status).toBe(401);
    } finally {
      await pool.query(`UPDATE institutions SET status = 'ACTIVE' WHERE id = $1`, [inst]);
    }
  });

  it('rejects reusing the same password on change-password', async () => {
    const u = await createUser();
    const login = await request(app).post(`${api}/login`).send({ email: u.email, password: PASSWORD });
    const res = await request(app).post(`${api}/change-password`)
      .set('Authorization', `Bearer ${login.body.accessToken}`)
      .send({ currentPassword: PASSWORD, newPassword: PASSWORD });
    expect(res.status).toBe(400);
  });

  it('rejects cross-origin refresh requests and writes audit logs on OTP login and token reuse', async () => {
    const u = await createUser();
    await request(app).post(`${api}/otp/request`).send({ email: u.email }).expect(200);
    const code = await latestOtp(u.email);
    const otpRes = await request(app).post(`${api}/otp/verify`).send({ email: u.email, code });
    expect(otpRes.status).toBe(200);
    const c1 = cookieOf(otpRes);

    const badOrigin = await request(app).post(`${api}/refresh`).set('Origin', 'https://evil.example').set('Cookie', c1);
    expect(badOrigin.status).toBe(403);

    await request(app).post(`${api}/refresh`).set('Cookie', c1).expect(200);
    await request(app).post(`${api}/refresh`).set('Cookie', c1).expect(401);

    const audits = await pool.query(
      `SELECT action FROM audit_logs WHERE actor_membership_id = $1`,
      [u.membershipId],
    );
    const actions = audits.rows.map((r) => r.action);
    expect(actions).toContain('LOGIN_OTP');
    expect(actions).toContain('REFRESH_REUSE_DETECTED');
  });

  it('rejects JWTs with wrong issuer or audience', async () => {
    const jwt = (await import('jsonwebtoken')).default;
    const { env } = await import('../src/config/env');
    const u = await createUser({ role: 'STUDENT' });
    const forged = jwt.sign({ mid: u.membershipId }, env.JWT_ACCESS_SECRET, {
      subject: u.userId,
      issuer: 'wrong-issuer',
      audience: 'wrong-audience',
      expiresIn: '5m',
      algorithm: 'HS256',
    });
    expect((await request(app).get(`${api}/me`).set('Authorization', `Bearer ${forged}`)).status).toBe(401);
  });
});
