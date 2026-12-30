import { Router } from 'express';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/authorize';
import { otpRequestLimiter, otpVerifyLimiter } from '../../middleware/rateLimit';
import { validateBody } from '../../middleware/validate';
import * as c from './onboarding.controller';
import * as s from './onboarding.schema';

export const onboardingRouter = Router();

// Public student self-registration & OTP verification
onboardingRouter.get('/sections', c.getDefaultSections);
onboardingRouter.post('/signup', otpRequestLimiter, validateBody(s.studentSignupSchema), c.signupStudent);
onboardingRouter.post('/signup/verify-otp', otpVerifyLimiter, validateBody(s.verifySignupOtpSchema), c.verifySignupOtp);

// Admin-only onboarding, CSV import, and pending student approval
onboardingRouter.get('/users', authenticate, requireRole('ADMIN'), c.listUsers);
onboardingRouter.post('/invite', authenticate, requireRole('ADMIN'), validateBody(s.inviteUserSchema), c.inviteUser);
onboardingRouter.post('/import-csv', authenticate, requireRole('ADMIN'), validateBody(s.bulkCsvSchema), c.importCsv);
onboardingRouter.post(
  '/students/:membershipId/decision',
  authenticate,
  requireRole('ADMIN'),
  validateBody(s.approvalDecisionSchema),
  c.decidePending,
);
