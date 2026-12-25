// mail.ts - SMTP transport.
// Development: Mailpit (localhost:1025, fake inbox at http://localhost:8025).
// Production:  Brevo (smtp-relay.brevo.com:587) or Resend (smtp.resend.com:465).
import nodemailer from 'nodemailer';
import { env } from './env';

export const transporter = nodemailer.createTransport({
  host: env.SMTP_HOST,
  port: env.SMTP_PORT,
  // Port 465 uses implicit TLS; port 587 upgrades via STARTTLS automatically.
  secure: env.SMTP_SECURE ?? env.SMTP_PORT === 465,
  auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
});
