// email.service.ts - provider abstraction over Brevo SMTP and Resend API,
// reusing the single email_outbox queue & retry worker in notifications/email.service.ts.
import { env } from '../../config/env';
import { sendViaBrevoSmtp, type EmailMessage } from './providers/brevo.provider';
import { sendViaResend } from './providers/resend.provider';

export type { EmailMessage };

export async function sendViaEmailProvider(mail: EmailMessage): Promise<void> {
  if (env.SMTP_PROVIDER === 'resend') {
    await sendViaResend(mail);
    return;
  }
  await sendViaBrevoSmtp(mail);
}

export { queueEmail, flushOutbox, flushOutboxSoon } from '../notifications/email.service';
