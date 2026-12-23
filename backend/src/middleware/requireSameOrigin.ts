// requireSameOrigin.ts - defense-in-depth CSRF guard for cookie-authenticated endpoints.
// Browsers send Origin on cross-origin POSTs (and Sec-Fetch-Site on modern browsers).
// Requests without an Origin header (e.g. curl, mobile apps, Supertest) are allowed unless
// Sec-Fetch-Site explicitly signals a cross-site request.
import type { RequestHandler } from 'express';
import { env } from '../config/env';
import { AppError } from '../lib/errors';

const ALLOWED_ORIGINS = new Set([new URL(env.CLIENT_ORIGIN).origin]);

export const requireSameOrigin: RequestHandler = (req, _res, next) => {
  const origin = req.get('origin');
  if (origin) {
    if (!ALLOWED_ORIGINS.has(origin)) {
      throw AppError.forbidden('Cross-origin request rejected');
    }
    next();
    return;
  }

  const fetchSite = req.get('sec-fetch-site');
  if (fetchSite && fetchSite !== 'same-origin' && fetchSite !== 'same-site' && fetchSite !== 'none') {
    throw AppError.forbidden('Cross-site request rejected');
  }

  next();
};
