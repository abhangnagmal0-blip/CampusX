// token.service.ts - short-lived ACCESS tokens (JWT).
// Design: access token lives 15 minutes and is kept in memory by the frontend.
// A long-lived REFRESH token (random, stored hashed in the database, sent as an httpOnly
// cookie) is used to get new access tokens. See auth.service.ts.
import jwt from 'jsonwebtoken';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';

export interface AccessClaims {
  sub: string; // user id
  mid: string; // membership id (which college the user is acting in)
}

const JWT_ISSUER = 'campusx-api';
const JWT_AUDIENCE = 'campusx-web';

export const signAccessToken = (userId: string, membershipId: string) =>
  jwt.sign({ mid: membershipId }, env.JWT_ACCESS_SECRET, {
    subject: userId,
    issuer: JWT_ISSUER,
    audience: JWT_AUDIENCE,
    expiresIn: `${env.ACCESS_TOKEN_TTL_MIN}m`,
    algorithm: 'HS256',
  });

export function verifyAccessToken(token: string): AccessClaims {
  try {
    const payload = jwt.verify(token, env.JWT_ACCESS_SECRET, {
      algorithms: ['HS256'],
      issuer: JWT_ISSUER,
      audience: JWT_AUDIENCE,
    });
    if (typeof payload === 'string' || !payload.sub || typeof payload.mid !== 'string') {
      throw new Error('bad claims');
    }
    return { sub: payload.sub, mid: payload.mid };
  } catch {
    throw AppError.unauthorized('Invalid or expired access token');
  }
}
