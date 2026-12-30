// brevo.provider.ts - sends email via configured SMTP transport (Brevo SMTP or Mailpit in dev).
import { env } from '../../../config/env';
import { transporter } from '../../../config/mail';

export interface EmailMessage {
  to: string;
  subject: string;
  text: string;
  html?: string;
}

export async function sendViaBrevoSmtp(mail: EmailMessage): Promise<void> {
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: mail.to,
    subject: mail.subject,
    text: mail.text,
    html: mail.html,
  });
}
