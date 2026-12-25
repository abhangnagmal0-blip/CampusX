// corrections.routes.ts - HOD approval workflow for locked attendance/marks + audit_logs.
// Every query runs inside withTenantTransaction so PostgreSQL RLS is enforced.
import { Router } from 'express';
import { z } from 'zod';
import { withTenantTransaction } from '../../config/db';
import { AppError } from '../../lib/errors';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/authorize';
import { validateBody } from '../../middleware/validate';
import { writeAudit } from '../audit/audit.service';

export const correctionsRouter = Router();

const createSchema = z.object({
  entityType: z.enum(['ATTENDANCE_SESSION', 'MARK']),
  entityId: z.string().uuid(),
  proposedData: z.record(z.unknown()),
  reason: z.string().trim().min(5, 'Please provide a clear reason').max(500),
});

const decisionSchema = z.object({
  decision: z.enum(['APPROVED', 'REJECTED']),
  decisionNote: z.string().trim().max(500).optional(),
});

const idParamSchema = z.string().uuid();

// GET /api/v1/corrections — Teachers see their own; HOD/Admin see all in their institution.
correctionsRouter.get('/', authenticate, requireRole('TEACHER', 'HOD', 'ADMIN'), async (req, res) => {
  const actor = req.actor!;
  const isOversight = actor.roles.includes('HOD') || actor.roles.includes('ADMIN');

  const rows = await withTenantTransaction(actor.institutionId, async (client) => {
    const r = await client.query(
      `SELECT cr.id, cr.entity_type, cr.entity_id, cr.proposed_data, cr.reason,
              cr.status, cr.decision_note, cr.created_at, cr.decided_at,
              req_u.full_name AS requested_by_name,
              dec_u.full_name AS decided_by_name
       FROM correction_requests cr
       JOIN institution_memberships req_m ON req_m.id = cr.requested_by AND req_m.institution_id = cr.institution_id
       JOIN users req_u ON req_u.id = req_m.user_id
       LEFT JOIN institution_memberships dec_m ON dec_m.id = cr.decided_by AND dec_m.institution_id = cr.institution_id
       LEFT JOIN users dec_u ON dec_u.id = dec_m.user_id
       WHERE cr.institution_id = $1
         AND ($2::boolean OR cr.requested_by = $3)
       ORDER BY cr.created_at DESC
       LIMIT 100`,
      [actor.institutionId, isOversight, actor.membershipId],
    );
    return r.rows;
  });

  res.json({ items: rows });
});

// POST /api/v1/corrections — Create a PENDING correction request and log it to audit_logs.
correctionsRouter.post(
  '/',
  authenticate,
  requireRole('TEACHER', 'HOD', 'ADMIN'),
  validateBody(createSchema),
  async (req, res) => {
    const actor = req.actor!;
    const { entityType, entityId, proposedData, reason } = req.body as z.infer<typeof createSchema>;

    const created = await withTenantTransaction(actor.institutionId, async (client) => {
      const r = await client.query(
        `INSERT INTO correction_requests
           (institution_id, entity_type, entity_id, proposed_data, reason, status, requested_by)
         VALUES ($1, $2, $3, $4, $5, 'PENDING', $6)
         RETURNING id, entity_type, entity_id, proposed_data, reason, status, created_at`,
        [actor.institutionId, entityType, entityId, JSON.stringify(proposedData), reason, actor.membershipId],
      );
      const row = r.rows[0];
      await writeAudit(client, {
        institutionId: actor.institutionId,
        actorMembershipId: actor.membershipId,
        action: 'CORRECTION_REQUESTED',
        entityType: 'correction_request',
        entityId: row.id,
        newData: { targetType: entityType, targetId: entityId, proposedData, reason },
      });
      return row;
    });

    res.status(201).json({ item: created });
  },
);

// POST /api/v1/corrections/:id/decision — HOD or Admin approves/rejects a PENDING request.
correctionsRouter.post(
  '/:id/decision',
  authenticate,
  requireRole('HOD', 'ADMIN'),
  validateBody(decisionSchema),
  async (req, res) => {
    const actor = req.actor!;
    const parsedId = idParamSchema.safeParse(req.params.id);
    if (!parsedId.success) throw AppError.badRequest('Invalid correction request ID');

    const { decision, decisionNote } = req.body as z.infer<typeof decisionSchema>;

    const updated = await withTenantTransaction(actor.institutionId, async (client) => {
      const existing = await client.query(
        `SELECT id, status, entity_type, entity_id, proposed_data, reason
         FROM correction_requests
         WHERE id = $1 AND institution_id = $2
         FOR UPDATE`,
        [parsedId.data, actor.institutionId],
      );
      if (existing.rows.length === 0) throw AppError.notFound('Correction request not found');
      const oldRow = existing.rows[0];
      if (oldRow.status !== 'PENDING') {
        throw AppError.badRequest(`Request is already ${oldRow.status}`);
      }

      const r = await client.query(
        `UPDATE correction_requests
         SET status = $1, decided_by = $2, decided_at = now(), decision_note = $3
         WHERE id = $4 AND institution_id = $5
         RETURNING id, entity_type, entity_id, proposed_data, reason, status, decision_note, decided_at`,
        [decision, actor.membershipId, decisionNote ?? null, parsedId.data, actor.institutionId],
      );
      const newRow = r.rows[0];

      await writeAudit(client, {
        institutionId: actor.institutionId,
        actorMembershipId: actor.membershipId,
        action: decision === 'APPROVED' ? 'CORRECTION_APPROVED' : 'CORRECTION_REJECTED',
        entityType: 'correction_request',
        entityId: newRow.id,
        oldData: { status: oldRow.status },
        newData: { status: newRow.status, decisionNote: decisionNote ?? null, targetType: oldRow.entity_type, targetId: oldRow.entity_id },
      });

      return newRow;
    });

    res.json({ item: updated });
  },
);
