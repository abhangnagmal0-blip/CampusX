// email.service.ts - the email OUTBOX.
// Instead of sending mail inside the request (slow, and lost if SMTP is down), we write a row
// to email_outbox. A worker (jobs/emailWorker.ts) sends it and retries on failure.
// Stage 7 (reminders) reuses this same outbox for deadline and attendance emails.
import type { Db } from '../../config/db';
import { pool } from '../../config/db';
import { env } from '../../config/env';
import { sendViaEmailProvider } from '../email/email.service';

export interface OutgoingEmail {
  to: string;
  subject: string;
  text: string;
  html?: string;
  institutionId?: string | null;
}

// Step 1: store the email. Pass a transaction client so it commits together with the rest.
export async function queueEmail(db: Db, mail: OutgoingEmail) {
  await db.query(
    `INSERT INTO email_outbox (institution_id, to_email, subject, body_text, body_html)
     VALUES ($1, $2, $3, $4, $5)`,
    [mail.institutionId ?? null, mail.to, mail.subject, mail.text, mail.html ?? null],
  );
}

const MAX_ATTEMPTS = 5;
let flushing = false;

// Step 2: send pending emails. Safe to call often; only one flush runs at a time per process,
// and SKIP LOCKED lets several server instances share the work without double-sending.
export async function flushOutbox(): Promise<number> {
  if (env.NODE_ENV === 'test' || flushing) return 0;
  flushing = true;
  let sent = 0;
  try {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const { rows } = await client.query(
        `SELECT id, to_email, subject, body_text, body_html, attempts FROM email_outbox
         WHERE status = 'PENDING' AND send_after <= now()
         ORDER BY created_at LIMIT 20 FOR UPDATE SKIP LOCKED`,
      );
      for (const row of rows) {
        try {
          await sendViaEmailProvider({
            to: row.to_email,
            subject: row.subject,
            text: row.body_text,
            html: row.body_html ?? undefined,
          });
          await client.query(`UPDATE email_outbox SET status='SENT', sent_at=now(), attempts=attempts+1 WHERE id=$1`, [row.id]);
          sent++;
        } catch (err) {
          const attempts = row.attempts + 1;
          const failed = attempts >= MAX_ATTEMPTS;
          // Retry later with a growing delay: 1, 2, 4, 8 minutes.
          await client.query(
            `UPDATE email_outbox SET attempts=$2, last_error=$3, status=$4,
                    send_after = now() + ($5 || ' minutes')::interval WHERE id=$1`,
            [row.id, attempts, String((err as Error).message).slice(0, 500),
             failed ? 'FAILED' : 'PENDING', String(2 ** (attempts - 1))],
          );
        }
      }
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  } finally {
    flushing = false;
  }
  return sent;
}

// Awaitable safe flush: completes SMTP/API delivery before serverless handlers freeze, without failing the request.
export async function flushOutboxSoon(): Promise<void> {
  try {
    await flushOutbox();
  } catch (e) {
    console.error('email flush failed', e);
  }
}
