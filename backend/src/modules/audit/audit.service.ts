// audit.service.ts - writes the "who did what, when" trail (audit_logs table).
// Never put passwords, tokens or OTPs in oldData/newData.
import type { Db } from '../../config/db';

export interface AuditEvent {
  institutionId: string;
  actorMembershipId?: string | null; // null = done by the system
  action: string;                    // e.g. PASSWORD_RESET
  entityType: string;                // e.g. user
  entityId?: string | null;
  oldData?: unknown;
  newData?: unknown;
}

const SENSITIVE_KEY = /^(password|password_hash|passwordhash|token|accesstoken|refreshtoken|token_hash|otp|code|code_hash|secret)$/i;

export function redactSensitive(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactSensitive);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEY.test(k) ? '[REDACTED]' : redactSensitive(v);
    }
    return out;
  }
  return value;
}

export async function writeAudit(db: Db, e: AuditEvent) {
  await db.query(
    `INSERT INTO audit_logs (institution_id, actor_membership_id, action, entity_type, entity_id, old_data, new_data)
     VALUES ($1, $2, $3, $4, $5, $6, $7)`,
    [
      e.institutionId, e.actorMembershipId ?? null, e.action, e.entityType, e.entityId ?? null,
      e.oldData === undefined ? null : JSON.stringify(redactSensitive(e.oldData)),
      e.newData === undefined ? null : JSON.stringify(redactSensitive(e.newData)),
    ],
  );
}
