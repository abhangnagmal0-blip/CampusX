// rateLimit.ts - slows down password guessing and OTP spamming, per IP address.
// (Per-account protection is separate: OTP attempts are limited in the database.)
import rateLimit from 'express-rate-limit';
import { env } from '../config/env';

const make = (max: number, windowMinutes: number) =>
  rateLimit({
    windowMs: windowMinutes * 60 * 1000,
    limit: max,
    standardHeaders: true,
    legacyHeaders: false,
    skip: () => env.NODE_ENV === 'test', // tests make many calls from one IP
    handler: (_req, res) =>
      res.status(429).json({ error: { code: 'TOO_MANY_REQUESTS', message: 'Too many attempts. Please wait and try again.' } }),
  });

export const loginLimiter = make(10, 15);          // password logins
export const otpRequestLimiter = make(5, 15);      // asking for a code (sends an email)
export const otpVerifyLimiter = make(15, 15);      // submitting a code
export const refreshLimiter = make(60, 15);        // session refresh
export const logoutLimiter = make(30, 15);         // logout
export const changePasswordLimiter = make(10, 15); // authenticated password changes
