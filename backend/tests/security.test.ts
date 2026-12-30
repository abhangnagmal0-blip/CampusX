import crypto from 'node:crypto';
import request from 'supertest';
import { beforeAll, describe, expect, it, vi } from 'vitest';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = 'postgres://campusx:test@localhost:5432/campusx';
process.env.JWT_ACCESS_SECRET = 'test-secret-key-that-is-at-least-32-chars-long';
process.env.FILE_SIGNING_SECRET = 'test-file-signing-secret-at-least-32-chars';

const mockGetActor = vi.fn();
vi.mock('../src/modules/auth/auth.repository', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/modules/auth/auth.repository')>();
  return { ...actual, getActor: mockGetActor };
});

describe('CampusX security controls', () => {
  let app: ReturnType<typeof import('../src/app').createApp>;
  let signAccessToken: typeof import('../src/modules/auth/token.service').signAccessToken;

  beforeAll(async () => {
    const appMod = await import('../src/app');
    const tokenMod = await import('../src/modules/auth/token.service');
    app = appMod.createApp();
    signAccessToken = tokenMod.signAccessToken;
  });

  it('rejects missing or tampered Bearer tokens with 401', async () => {
    for (const path of ['/api/v1/admin/ping', '/api/v1/onboarding/users', '/api/v1/corrections', '/api/v1/audit-logs']) {
      const noTok = await request(app).get(path);
      expect(noTok.status).toBe(401);

      const badTok = await request(app).get(path).set('Authorization', 'Bearer invalid.jwt.token');
      expect(badTok.status).toBe(401);
    }
  });

  it('blocks PENDING students from accessing authenticated endpoints (401)', async () => {
    const token = signAccessToken('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
    mockGetActor.mockResolvedValueOnce({
      userId: '11111111-1111-1111-1111-111111111111',
      membershipId: '22222222-2222-2222-2222-222222222222',
      institutionId: '33333333-3333-3333-3333-333333333333',
      email: 'pending@campusx.local',
      fullName: 'Pending Student',
      roles: ['STUDENT'],
      isActive: true,
      membershipStatus: 'PENDING',
      mustChangePassword: false,
    });

    const res = await request(app).get('/api/v1/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(401);
  });

  it('enforces RBAC: Student gets 403 on Admin, HOD, and Teacher routes', async () => {
    const token = signAccessToken('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
    const studentActor = {
      userId: '11111111-1111-1111-1111-111111111111',
      membershipId: '22222222-2222-2222-2222-222222222222',
      institutionId: '33333333-3333-3333-3333-333333333333',
      email: 'student@campusx.local',
      fullName: 'Student User',
      roles: ['STUDENT'],
      isActive: true,
      membershipStatus: 'ACTIVE',
      mustChangePassword: false,
    };

    for (const path of ['/api/v1/admin/ping', '/api/v1/onboarding/users', '/api/v1/corrections', '/api/v1/audit-logs']) {
      mockGetActor.mockResolvedValueOnce(studentActor);
      const res = await request(app).get(path).set('Authorization', `Bearer ${token}`);
      expect(res.status).toBe(403);
    }
  });

  it('enforces RBAC: Teacher gets 403 on Admin and HOD-only routes', async () => {
    const token = signAccessToken('11111111-1111-1111-1111-111111111111', '22222222-2222-2222-2222-222222222222');
    const teacherActor = {
      userId: '11111111-1111-1111-1111-111111111111',
      membershipId: '22222222-2222-2222-2222-222222222222',
      institutionId: '33333333-3333-3333-3333-333333333333',
      email: 'teacher@campusx.local',
      fullName: 'Teacher User',
      roles: ['TEACHER'],
      isActive: true,
      membershipStatus: 'ACTIVE',
      mustChangePassword: false,
    };

    mockGetActor.mockResolvedValueOnce(teacherActor);
    const adminRes = await request(app).get('/api/v1/admin/ping').set('Authorization', `Bearer ${token}`);
    expect(adminRes.status).toBe(403);

    mockGetActor.mockResolvedValueOnce(teacherActor);
    const decisionRes = await request(app)
      .post('/api/v1/corrections/44444444-4444-4444-4444-444444444444/decision')
      .set('Authorization', `Bearer ${token}`)
      .send({ decision: 'APPROVED' });
    expect(decisionRes.status).toBe(403);
  });

  it('rejects expired and tampered signed file download URLs with 401', async () => {
    const fileId = crypto.randomUUID();
    const instId = crypto.randomUUID();
    const expired = Math.floor(Date.now() / 1000) - 60;
    const future = Math.floor(Date.now() / 1000) + 300;

    const expiredRes = await request(app).get(
      `/api/v1/files/${fileId}/download?inst=${instId}&exp=${expired}&sig=tampered`,
    );
    expect(expiredRes.status).toBe(401);

    const tamperedRes = await request(app).get(
      `/api/v1/files/${fileId}/download?inst=${instId}&exp=${future}&sig=tampered-signature`,
    );
    expect(tamperedRes.status).toBe(401);
  });

  it('blocks path traversal in local storage adapter', async () => {
    const { safeLocalPath } = await import('../src/modules/storage/storage.adapter');
    expect(() => safeLocalPath('../../etc/passwd')).toThrow('Invalid storage path');
  });

  it('verifies Argon2id password hashing and HMAC OTP comparison', async () => {
    const { hashPassword, verifyPassword, hashOtp, safeEqualHex } = await import('../src/lib/crypto');
    const hashed = await hashPassword('CampusX@2026');
    expect(await verifyPassword(hashed, 'CampusX@2026')).toBe(true);
    expect(await verifyPassword(hashed, 'WrongPass')).toBe(false);
    expect(await verifyPassword('malformed-hash', 'CampusX@2026')).toBe(false);

    const otpHash = hashOtp('user-1', 'SIGNUP', '654321');
    expect(safeEqualHex(otpHash, hashOtp('user-1', 'SIGNUP', '654321'))).toBe(true);
    expect(safeEqualHex(otpHash, hashOtp('user-1', 'SIGNUP', '000000'))).toBe(false);
  });
});
