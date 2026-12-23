// email.service.ts - the email OUTBOX.
// Instead of sending mail inside the request (slow, and lost if SMTP is down), we write a row
// to email_outbox. A worker (jobs/emailWorker.ts) sends it and retries on failure.
// Stage 7 (reminders) reuses this same outbox for deadline and attendance emails.
import type { Db } from '../../config/db';
import { pool } from '../../config/db';
import { transporter } from '../../config/mail';
import { env } from '../../config/env';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  institutionId?: string | null;
  redactAfterSend?: boolean;
}

// Step 1: store the email. Pass a transaction client so it commits together with the rest.
export async function queueEmail(db: Db, mail: OutgoingEmail) {
  await db.query(
    `INSERT INTO email_outbox (institution_id, to_email, subject, body_text, body_html, redact_after_send)
     VALUES ($1, $2, $3, $4, $5, $6)`,
    [mail.institutionId ?? null, mail.to, mail.subject, mail.text, mail.html ?? null, mail.redactAfterSend ?? false],
  );
}

const MAX_ATTEMPTS = 5;
const LEASE_MINUTES = 2;
let flushing = false;

interface ClaimedEmail {
  id: string;
  to_email: string;
  subject: string;
  body_text: string;
  body_html: string | null;
  attempts: number;
  redact_after_send: boolean;
}

// Step 2: send pending emails.
// Claims rows with a short DB transaction (leasing send_after so other workers skip them),
// performs SMTP I/O OUTSIDE the DB transaction so locks/connections are not held open,
// then marks each row SENT (redacting OTP bodies when redact_after_send is true) or retries.
export async function flushOutbox(): Promise<number> {
  if (env.NODE_ENV === 'test' || flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    let rows: ClaimedEmail[] = [];
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const claimed = await client.query<ClaimedEmail>(
        `UPDATE email_outbox o
         SET send_after = now() + ($1 || ' minutes')::interval
         FROM (
           SELECT id FROM email_outbox
           WHERE status = 'PENDING' AND send_after <= now()
           ORDER BY created_at
           LIMIT 20
           FOR UPDATE SKIP LOCKED
         ) c
         WHERE o.id = c.id
         RETURNING o.id, o.to_email, o.subject, o.body_text, o.body_html, o.attempts, o.redact_after_send`,
        [String(LEASE_MINUTES)],
      );
      rows = claimed.rows;
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }

    for (const row of rows) {
      try {
        await transporter.sendMail({
          from: env.SMTP_FROM, to: row.to_email, subject: row.subject,
          text: row.body_text, html: row.body_html ?? undefined,
        });
        await pool.query(
          `UPDATE email_outbox
           SET status = 'SENT',
               sent_at = now(),
               attempts = attempts + 1,
               body_text = CASE WHEN redact_after_send THEN '[REDACTED]' ELSE body_text END,
               body_html = CASE WHEN redact_after_send THEN NULL ELSE body_html END
           WHERE id = $1`,
          [row.id],
        );
        sent++;
      } catch (err) {
        const attempts = row.attempts + 1;
        const failed = attempts >= MAX_ATTEMPTS;
        // Retry later with a growing delay: 1, 2, 4, 8 minutes.
        await pool.query(
          `UPDATE email_outbox
           SET attempts = $2,
               last_error = $3,
               status = $4,
               body_text = CASE WHEN $4 = 'FAILED' AND redact_after_send THEN '[REDACTED]' ELSE body_text END,
               body_html = CASE WHEN $4 = 'FAILED' AND redact_after_send THEN NULL ELSE body_html END,
               send_after = now() + ($5 || ' minutes')::interval
           WHERE id = $1`,
          [row.id, attempts, String((err as Error).message).slice(0, 500),
           failed ? 'FAILED' : 'PENDING', String(2 ** (attempts - 1))],
        );
      }
    }
  } finally {
    flushing = false;
  }
  return sent;
}

// Fire-and-forget: try to send right away without making the user wait.
export const flushOutboxSoon = () => { flushOutbox().catch((e) => console.error('email flush failed', e)); };
