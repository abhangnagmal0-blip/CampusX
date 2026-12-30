// crypto.ts - password hashing, random codes and token hashing in one place.
import crypto from 'node:crypto';
import { hash, verify } from '@node-rs/argon2';
import { env } from '../config/env';

// ---- Passwords: Argon2id (what the database PDF asks for). Settings follow OWASP guidance.
const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

export const hashPassword = (plain: string) => hash(plain, ARGON_OPTIONS);

export async function verifyPassword(hashed: string, plain: string): Promise<boolean> {
  try {
    return await verify(hashed, plain);
  } catch {
    return false; // a malformed hash must never crash a login request
  }
}

// A fake hash used when the email does not exist, so a login for an unknown email takes about
// as long as a real one and does not reveal which emails are registered.
let dummy: Promise<string> | null = null;
export const dummyPasswordHash = () => (dummy ??= hashPassword('not-a-real-password-for-timing'));

// ---- Tokens
export const sha256Hex = (value: string) => crypto.createHash('sha256').update(value).digest('hex');

// Random, URL-safe token (used for refresh tokens). Only its SHA-256 hash is stored in the DB.
export const randomToken = (bytes = 48) => crypto.randomBytes(bytes).toString('base64url');

// ---- One-time codes (OTP)
// 6 digits only have 1,000,000 possibilities, so a plain hash could be brute-forced if the
// database leaked. We use an HMAC with a server secret, so the stored hash is useless without it.
const otpKey = crypto
  .createHash('sha256')
  .update(`otp-pepper:${env.OTP_HMAC_SECRET ?? env.JWT_ACCESS_SECRET}`)
  .digest();

export const generateOtp = () => crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');

export const hashOtp = (userId: string, purpose: string, code: string) =>
  crypto.createHmac('sha256', otpKey).update(`${userId}:${purpose}:${code}`).digest('hex');

// Constant-time comparison, so response time does not leak how many characters matched.
export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, 'hex');
  const bb = Buffer.from(b, 'hex');
  return ba.length === bb.length && crypto.timingSafeEqual(ba, bb);
}
