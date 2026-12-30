// resend.provider.ts - sends email via Resend HTTPS API (or falls back to SMTP if configured).
import { env } from '../../../config/env';
import type { EmailMessage } from './brevo.provider';

export async function sendViaResend(mail: EmailMessage): Promise<void> {
  if (!env.RESEND_API_KEY) {
    throw new Error('RESEND_API_KEY is required when SMTP_PROVIDER=resend');
  }

  const res = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: env.SMTP_FROM,
      to: [mail.to],
      subject: mail.subject,
      text: mail.text,
      html: mail.html,
    }),
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => '');
    throw new Error(`Resend API error (${res.status}): ${detail.slice(0, 300)}`);
  }
}
