// auth.controller.ts - the HTTP layer: read the request, call the service, send the response.
// No business rules here. The refresh token travels ONLY in an httpOnly cookie, so JavaScript
// on the page (and therefore any XSS attack) can never read it.
import type { Request, RequestHandler, Response } from 'express';
import { env } from '../../config/env';
import * as service from './auth.service';
import type { AuthResult, SessionMeta } from './auth.service';
import { AppError } from '../../lib/errors';

const COOKIE = 'cx_refresh';

const cookieBaseOptions = () => ({
  httpOnly: true,
  secure: env.NODE_ENV === 'production', // HTTPS only in production
  sameSite: 'lax' as const,
  path: '/api/v1/auth',                  // sent only to auth endpoints
});

const meta = (req: Request): SessionMeta => ({ userAgent: req.get('user-agent') ?? undefined, ip: req.ip });

function setRefreshCookie(res: Response, token: string) {
  res.cookie(COOKIE, token, {
    ...cookieBaseOptions(),
    maxAge: env.REFRESH_TOKEN_TTL_DAYS * 86_400_000,
  });
}

// Sends the access token + user in the body, the refresh token in the cookie.
function sendSession(res: Response, result: AuthResult, status = 200) {
  setRefreshCookie(res, result.refreshToken);
  res.status(status).json({ accessToken: result.accessToken, user: result.user });
}

export const login: RequestHandler = async (req, res) => {
  sendSession(res, await service.loginWithPassword(req.body.email, req.body.password, meta(req)));
};

export const requestLoginOtp: RequestHandler = async (req, res) => {
  await service.requestLoginOtp(req.body.email);
  res.json({ message: 'If the email is registered, a code has been sent.' }); // same answer either way
};

export const loginWithOtp: RequestHandler = async (req, res) => {
  sendSession(res, await service.loginWithOtp(req.body.email, req.body.code, meta(req)));
};

export const forgotPassword: RequestHandler = async (req, res) => {
  await service.requestPasswordReset(req.body.email);
  res.json({ message: 'If the email is registered, a reset code has been sent.' });
};

export const resetPassword: RequestHandler = async (req, res) => {
  await service.resetPassword(req.body.email, req.body.code, req.body.newPassword);
  res.json({ message: 'Password updated. Please sign in.' });
};

export const acceptInvite: RequestHandler = async (req, res) => {
  sendSession(res, await service.acceptInvite(req.body.email, req.body.code, req.body.password, meta(req)));
};

export const refresh: RequestHandler = async (req, res) => {
  sendSession(res, await service.refreshSession(req.cookies?.[COOKIE], meta(req)));
};

export const logout: RequestHandler = async (req, res) => {
  await service.logout(req.cookies?.[COOKIE]);
  res.clearCookie(COOKIE, cookieBaseOptions());
  res.json({ message: 'Signed out' });
};

export const me: RequestHandler = (req, res) => {
  if (!req.actor) throw AppError.unauthorized();
  res.json({ user: service.toMe(req.actor) });
};

export const changePassword: RequestHandler = async (req, res) => {
  if (!req.actor) throw AppError.unauthorized();
  sendSession(res, await service.changePassword(req.actor, req.body.currentPassword, req.body.newPassword, meta(req)));
};
