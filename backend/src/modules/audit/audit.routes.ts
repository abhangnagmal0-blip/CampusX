// audit.routes.ts - read-only audit trail for HOD & Admin.
import { Router } from 'express';
import { withTenantTransaction } from '../../config/db';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/authorize';

export const auditRouter = Router();

auditRouter.get('/', authenticate, requireRole('HOD', 'ADMIN'), async (req, res) => {
  const actor = req.actor!;
  const rawLimit = Number(req.query.limit ?? 50);
  const limit = Number.isFinite(rawLimit) ? Math.min(Math.max(Math.trunc(rawLimit), 1), 200) : 50;

  const items = await withTenantTransaction(actor.institutionId, async (client) => {
    const r = await client.query(
      `SELECT a.id, a.action, a.entity_type, a.entity_id, a.old_data, a.new_data, a.created_at,
              u.full_name AS actor_name, u.email AS actor_email
       FROM audit_logs a
       LEFT JOIN institution_memberships m ON m.id = a.actor_membership_id AND m.institution_id = a.institution_id
       LEFT JOIN users u ON u.id = m.user_id
       WHERE a.institution_id = $1
       ORDER BY a.created_at DESC
       LIMIT $2`,
      [actor.institutionId, limit],
    );
    return r.rows;
  });

  res.json({ items });
});
