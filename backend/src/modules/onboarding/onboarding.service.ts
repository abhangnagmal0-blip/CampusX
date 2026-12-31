import { env } from '../../config/env';
import { pool, withTenantTransaction } from '../../config/db';
import { getOrSetTenantCache, invalidateCacheKeys, tenantCacheKey } from '../../config/redis';
import { generateOtp, hashOtp, hashPassword, safeEqualHex } from '../../lib/crypto';
import { AppError } from '../../lib/errors';
import type { Actor, Role } from '../access/actor';
import { writeAudit } from '../audit/audit.service';
import * as authRepo from '../auth/auth.repository';
import { flushOutboxSoon, queueEmail } from '../notifications/email.service';
import { otpEmail } from '../notifications/email.templates';
import * as repo from './onboarding.repository';

interface InviteInput {
  email: string;
  fullName: string;
  role: Role;
  departmentId?: string;
  classSectionId?: string;
  admissionNo?: string;
  rollNumber?: string;
  staffCode?: string;
}

function mapPgConflict(err: unknown): never {
  const pgErr = err as { code?: string; detail?: string; constraint?: string };
  if (pgErr?.code === '23505') {
    if (pgErr.constraint?.includes('roll_number')) {
      throw AppError.badRequest('Roll number is already assigned in this division');
    }
    if (pgErr.constraint?.includes('admission_no')) {
      throw AppError.badRequest('Admission number already exists in this institution');
    }
    if (pgErr.constraint?.includes('staff_code')) {
      throw AppError.badRequest('Staff code already exists in this institution');
    }
    throw AppError.badRequest('A user with this email or identifier already exists');
  }
  throw err;
}

export async function inviteSingleUser(actor: Actor, input: InviteInput) {
  try {
    const result = await withTenantTransaction(actor.institutionId, async (tx) => {
      const existingUserId = await repo.findUserIdByEmail(tx, input.email);
      if (existingUserId) {
        throw AppError.badRequest('Email is already registered');
      }

      const roleId = await repo.findRoleId(tx, input.role);
      if (!roleId) throw AppError.badRequest(`Unknown role: ${input.role}`);

      const userId = await repo.createUser(tx, input.email, input.fullName, null);
      const membershipId = await repo.createMembership(tx, actor.institutionId, userId, 'INVITED');
      await repo.assignMembershipRole(tx, membershipId, roleId);

      if (input.role === 'STUDENT') {
        const admissionNo = input.admissionNo ?? `ADM-${Date.now().toString().slice(-6)}`;
        const profileId = await repo.createStudentProfile(tx, actor.institutionId, membershipId, admissionNo);
        if (input.classSectionId && input.rollNumber) {
          await repo.createStudentEnrollment(tx, actor.institutionId, profileId, input.classSectionId, input.rollNumber);
        }
      } else if (input.role === 'TEACHER' || input.role === 'HOD') {
        const staffCode = input.staffCode ?? `STF-${Date.now().toString().slice(-6)}`;
        await repo.createFacultyProfile(tx, actor.institutionId, membershipId, staffCode, input.departmentId);
      }

      const code = generateOtp();
      const ttlMin = 72 * 60;
      await authRepo.replaceOtp(
        tx,
        userId,
        'INVITE',
        hashOtp(userId, 'INVITE', code),
        new Date(Date.now() + ttlMin * 60_000),
      );
      await queueEmail(tx, {
        to: input.email,
        institutionId: actor.institutionId,
        ...otpEmail('INVITE', input.fullName, code, ttlMin),
      });

      await writeAudit(tx, {
        institutionId: actor.institutionId,
        actorMembershipId: actor.membershipId,
        action: 'USER_INVITED',
        entityType: 'institution_membership',
        entityId: membershipId,
        newData: { email: input.email, fullName: input.fullName, role: input.role },
      });

      return { userId, membershipId, email: input.email, status: 'INVITED' as const };
    });

    await invalidateCacheKeys(tenantCacheKey(actor.institutionId, 'onboarding', 'users:all'));
    flushOutboxSoon();
    return result;
  } catch (err) {
    mapPgConflict(err);
  }
}

function parseCsvRows(csvText: string): string[][] {
  return csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0)
    .map((line) => line.split(',').map((cell) => cell.trim()));
}

export async function bulkImportCsv(
  actor: Actor,
  input: { importType: 'STUDENTS' | 'FACULTY'; fileName: string; csvText: string },
) {
  const rows = parseCsvRows(input.csvText);
  if (rows.length < 2) {
    throw AppError.badRequest('CSV must include a header row and at least one data row');
  }

  const headers = rows[0].map((h) => h.toLowerCase());
  const emailIdx = headers.indexOf('email');
  const nameIdx = headers.indexOf('full_name') !== -1 ? headers.indexOf('full_name') : headers.indexOf('fullname');
  const codeIdx =
    input.importType === 'STUDENTS'
      ? headers.indexOf('admission_no')
      : headers.indexOf('staff_code');
  const rollIdx = headers.indexOf('roll_number');
  const sectionIdx = headers.indexOf('class_section_id');

  if (emailIdx === -1 || nameIdx === -1) {
    throw AppError.badRequest('CSV header must include "email" and "full_name" columns');
  }

  const dataRows = rows.slice(1);
  const errors: Array<{ row: number; message: string }> = [];
  const invited: Array<{ email: string; membershipId: string }> = [];

  for (let i = 0; i < dataRows.length; i++) {
    const cols = dataRows[i];
    const rowNum = i + 2;
    const email = cols[emailIdx] ?? '';
    const fullName = cols[nameIdx] ?? '';

    if (!email.includes('@') || fullName.length < 2) {
      errors.push({ row: rowNum, message: 'Invalid email or full_name' });
      continue;
    }

    try {
      const created = await inviteSingleUser(actor, {
        email,
        fullName,
        role: input.importType === 'STUDENTS' ? 'STUDENT' : 'TEACHER',
        admissionNo: input.importType === 'STUDENTS' && codeIdx !== -1 ? cols[codeIdx] || undefined : undefined,
        staffCode: input.importType === 'FACULTY' && codeIdx !== -1 ? cols[codeIdx] || undefined : undefined,
        rollNumber: rollIdx !== -1 ? cols[rollIdx] || undefined : undefined,
        classSectionId: sectionIdx !== -1 ? cols[sectionIdx] || undefined : undefined,
      });
      invited.push({ email: created.email, membershipId: created.membershipId });
    } catch (err) {
      errors.push({ row: rowNum, message: (err as Error).message });
    }
  }

  const batch = await withTenantTransaction(actor.institutionId, async (tx) => {
    const createdBatch = await repo.createImportBatch(tx, {
      institutionId: actor.institutionId,
      importType: input.importType,
      fileName: input.fileName,
      status: invited.length > 0 ? 'COMMITTED' : 'FAILED',
      totalRows: dataRows.length,
      errorRows: errors.length,
      errors,
      createdBy: actor.membershipId,
    });
    await writeAudit(tx, {
      institutionId: actor.institutionId,
      actorMembershipId: actor.membershipId,
      action: 'BULK_IMPORT_EXECUTED',
      entityType: 'import_batch',
      entityId: createdBatch.id,
      newData: { importType: input.importType, totalRows: dataRows.length, imported: invited.length, errorRows: errors.length },
    });
    return createdBatch;
  });

  return { batch, importedCount: invited.length, errors };
}

export async function listDefaultClassSections() {
  const inst = await repo.findInstitutionByCode(pool, env.DEFAULT_INSTITUTION_CODE);
  if (!inst) return [];
  return getOrSetTenantCache(inst.id, 'onboarding', 'sections', 300, () =>
    repo.listClassSectionsByInstitution(pool, inst.id),
  );
}

export async function registerStudent(input: {
  institutionCode?: string;
  email: string;
  fullName: string;
  password: string;
  admissionNo: string;
  classSectionId?: string;
  rollNumber?: string;
}) {
  const inst = await repo.findInstitutionByCode(pool, input.institutionCode ?? env.DEFAULT_INSTITUTION_CODE);
  if (!inst) throw AppError.badRequest('Institution not found');

  const passwordHash = await hashPassword(input.password);

  try {
    await withTenantTransaction(inst.id, async (tx) => {
      const existing = await repo.findUserIdByEmail(tx, input.email);
      if (existing) {
        throw AppError.badRequest('Email is already registered');
      }

      const studentRoleId = await repo.findRoleId(tx, 'STUDENT');
      if (!studentRoleId) throw new Error('STUDENT role missing');

      const userId = await repo.createUser(tx, input.email, input.fullName, passwordHash);
      const membershipId = await repo.createMembership(tx, inst.id, userId, 'PENDING');
      await repo.assignMembershipRole(tx, membershipId, studentRoleId);

      const profileId = await repo.createStudentProfile(tx, inst.id, membershipId, input.admissionNo);
      if (input.classSectionId && input.rollNumber) {
        await repo.createStudentEnrollment(tx, inst.id, profileId, input.classSectionId, input.rollNumber);
      }

      const code = generateOtp();
      await authRepo.replaceOtp(
        tx,
        userId,
        'SIGNUP',
        hashOtp(userId, 'SIGNUP', code),
        new Date(Date.now() + 10 * 60_000),
      );
      await queueEmail(tx, {
        to: input.email,
        institutionId: inst.id,
        ...otpEmail('SIGNUP', input.fullName, code, 10),
      });

      await writeAudit(tx, {
        institutionId: inst.id,
        actorMembershipId: membershipId,
        action: 'STUDENT_SIGNUP_SUBMITTED',
        entityType: 'institution_membership',
        entityId: membershipId,
        newData: { email: input.email, admissionNo: input.admissionNo, status: 'PENDING' },
      });
    });

    await invalidateCacheKeys(tenantCacheKey(inst.id, 'onboarding', 'users:all'));
    flushOutboxSoon();
    return { message: 'Registration submitted. Check your email for the 6-digit verification code.' };
  } catch (err) {
    mapPgConflict(err);
  }
}

export async function verifyStudentSignupOtp(email: string, code: string) {
  const user = await authRepo.findUserByEmail(pool, email);
  if (!user || !user.is_active || user.membership_status !== 'PENDING') {
    throw AppError.badRequest('Invalid or expired verification request');
  }

  const verified = await withTenantTransaction(user.institution_id!, async (tx) => {
    const otp = await authRepo.lockActiveOtp(tx, user.id, 'SIGNUP');
    if (!otp || otp.attempts >= env.OTP_MAX_ATTEMPTS) return false;

    const ok = safeEqualHex(otp.code_hash, hashOtp(user.id, 'SIGNUP', code));
    if (ok) {
      await authRepo.consumeOtp(tx, otp.id);
      await tx.query('UPDATE users SET email_verified_at = COALESCE(email_verified_at, now()) WHERE id = $1', [user.id]);
      await writeAudit(tx, {
        institutionId: user.institution_id!,
        actorMembershipId: user.membership_id,
        action: 'STUDENT_EMAIL_VERIFIED',
        entityType: 'user',
        entityId: user.id,
      });
    } else {
      await authRepo.bumpOtpAttempts(tx, otp.id);
    }
    return ok;
  });

  if (!verified) throw AppError.badRequest('Invalid or expired code');
  return { message: 'Email verified. Your account is pending Admin approval.' };
}

export async function listUsers(actor: Actor, status?: string) {
  if (!status) {
    return getOrSetTenantCache(actor.institutionId, 'onboarding', 'users:all', 60, () =>
      withTenantTransaction(actor.institutionId, (tx) =>
        repo.listInstitutionUsers(tx, actor.institutionId),
      ),
    );
  }
  return withTenantTransaction(actor.institutionId, (tx) =>
    repo.listInstitutionUsers(tx, actor.institutionId, status),
  );
}

export async function decidePendingStudent(
  actor: Actor,
  membershipId: string,
  decision: 'APPROVED' | 'REJECTED',
  note?: string,
) {
  const updated = await withTenantTransaction(actor.institutionId, async (tx) => {
    const target = await repo.findPendingMembership(tx, actor.institutionId, membershipId);
    if (!target) throw AppError.notFound('Membership not found');
    if (target.status !== 'PENDING') {
      throw AppError.badRequest(`Membership is already ${target.status}`);
    }

    const nextStatus = decision === 'APPROVED' ? 'ACTIVE' : 'SUSPENDED';
    await repo.updateMembershipStatus(tx, actor.institutionId, membershipId, nextStatus);

    await writeAudit(tx, {
      institutionId: actor.institutionId,
      actorMembershipId: actor.membershipId,
      action: decision === 'APPROVED' ? 'STUDENT_APPROVED' : 'STUDENT_REJECTED',
      entityType: 'institution_membership',
      entityId: membershipId,
      oldData: { status: target.status },
      newData: { status: nextStatus, note: note ?? null },
    });

    return { membershipId, status: nextStatus };
  });
  await invalidateCacheKeys(tenantCacheKey(actor.institutionId, 'onboarding', 'users:all'));
  return updated;
}
