import { z } from 'zod';

export const inviteUserSchema = z.object({
  email: z.string().trim().email().max(254),
  fullName: z.string().trim().min(2).max(120),
  role: z.enum(['STUDENT', 'TEACHER', 'HOD', 'ADMIN']),
  departmentId: z.string().uuid().optional(),
  classSectionId: z.string().uuid().optional(),
  admissionNo: z.string().trim().min(2).max(40).optional(),
  rollNumber: z.string().trim().min(1).max(30).optional(),
  staffCode: z.string().trim().min(2).max(40).optional(),
});

export const bulkCsvSchema = z.object({
  importType: z.enum(['STUDENTS', 'FACULTY']),
  fileName: z.string().trim().min(1).max(150),
  csvText: z.string().trim().min(1).max(500_000),
});

export const studentSignupSchema = z.object({
  institutionCode: z.string().trim().min(2).max(30).optional(),
  email: z.string().trim().email().max(254),
  fullName: z.string().trim().min(2).max(120),
  password: z.string().min(8).max(128),
  admissionNo: z.string().trim().min(2).max(40),
  classSectionId: z.string().uuid().optional(),
  rollNumber: z.string().trim().min(1).max(30).optional(),
});

export const verifySignupOtpSchema = z.object({
  email: z.string().trim().email().max(254),
  code: z.string().trim().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

export const approvalDecisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  note: z.string().trim().max(500).optional(),
});
