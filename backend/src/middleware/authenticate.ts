// authenticate.ts - proves who is calling the API.
// Reads "Authorization: Bearer <access token>", verifies it, then loads the user and their
// roles from the database. The token only carries IDs; roles are never trusted from the token.
import type { RequestHandler } from 'express';
import { pool } from '../config/db';
import { AppError } from '../lib/errors';
import { verifyAccessToken } from '../modules/auth/token.service';
import { getActor } from '../modules/auth/auth.repository';

function makeAuthenticator(allowPendingPasswordChange: boolean): RequestHandler {
  return async (req, _res, next) => {
    const header = req.headers.authorization;
    if (!header?.startsWith('Bearer ')) throw AppError.unauthorized('Missing access token');

    const claims = verifyAccessToken(header.slice(7));
    const actor = await getActor(pool, claims.mid, claims.sub);
    if (!actor || !actor.isActive || actor.membershipStatus !== 'ACTIVE' || actor.institutionStatus !== 'ACTIVE') {
      throw AppError.unauthorized('Account is not active');
    }
    // Accounts flagged "must change password" can only reach the change-password endpoints.
    if (actor.mustChangePassword && !allowPendingPasswordChange) {
      throw new AppError(403, 'PASSWORD_CHANGE_REQUIRED', 'You must change your password first');
    }
    req.actor = actor;
    next();
  };
}

export const authenticate = makeAuthenticator(false);
// Variant used only by /me, /change-password and /logout.
export const authenticateAllowingPasswordChange = makeAuthenticator(true);
