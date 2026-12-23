// auth.routes.ts - the auth URLs. Mounted at /api/v1/auth.
//
//   POST /login              email + password
//   POST /otp/request        email a login code
//   POST /otp/verify         email + code  -> signed in
//   POST /forgot-password    email a reset code
//   POST /reset-password     email + code + new password
//   POST /accept-invite      email + code + new password (first-time activation)
//   POST /refresh            new access token (uses the httpOnly cookie)
//   POST /logout
//   GET  /me                 who am I
//   POST /change-password    logged in
import { Router } from 'express';
import { validateBody } from '../../middleware/validate';
import {
  changePasswordLimiter,
  loginLimiter,
  logoutLimiter,
  otpRequestLimiter,
  otpVerifyLimiter,
  refreshLimiter,
} from '../../middleware/rateLimit';
import { requireSameOrigin } from '../../middleware/requireSameOrigin';
import { authenticateAllowingPasswordChange } from '../../middleware/authenticate';
import * as c from './auth.controller';
import * as s from './auth.schema';

export const authRouter = Router();

authRouter.post('/login', loginLimiter, validateBody(s.loginSchema), c.login);
authRouter.post('/otp/request', otpRequestLimiter, validateBody(s.emailOnlySchema), c.requestLoginOtp);
authRouter.post('/otp/verify', otpVerifyLimiter, validateBody(s.otpLoginSchema), c.loginWithOtp);
authRouter.post('/forgot-password', otpRequestLimiter, validateBody(s.emailOnlySchema), c.forgotPassword);
authRouter.post('/reset-password', otpVerifyLimiter, validateBody(s.resetPasswordSchema), c.resetPassword);
authRouter.post('/accept-invite', otpVerifyLimiter, validateBody(s.acceptInviteSchema), c.acceptInvite);
authRouter.post('/refresh', refreshLimiter, requireSameOrigin, c.refresh);
authRouter.post('/logout', logoutLimiter, requireSameOrigin, c.logout);
authRouter.get('/me', authenticateAllowingPasswordChange, c.me);
authRouter.post('/change-password', authenticateAllowingPasswordChange, changePasswordLimiter, validateBody(s.changePasswordSchema), c.changePassword);
