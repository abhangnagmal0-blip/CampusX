// storage.routes.ts - Private file storage backed by file_assets + short-lived signed URLs.
// Actual files are stored privately (never publicly served) under STORAGE_DIR (local dev)
// and ready for S3 / Cloudflare R2 via STORAGE_DRIVER=s3 in production.
import crypto from 'node:crypto';
import path from 'node:path';
import { Router } from 'express';
import { z } from 'zod';
import { env } from '../../config/env';
import { withTenantTransaction } from '../../config/db';
import { AppError } from '../../lib/errors';
import { authenticate } from '../../middleware/authenticate';
import { requireRole } from '../../middleware/authorize';
import { validateBody } from '../../middleware/validate';
import { writeAudit } from '../audit/audit.service';
import {
  deletePrivateObject,
  getPrivateSignedS3Url,
  putPrivateObject,
  readPrivateLocalObject,
  scanBufferForMalware,
} from './storage.adapter';

export const storageRouter = Router();

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB
const SIGNED_TTL_SECONDS = 300;     // 5 minutes
const ALLOWED_MIME = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]);
const ALLOWED_EXT = new Set(['.pdf', '.png', '.jpg', '.jpeg', '.docx']);

const uploadSchema = z.object({
  fileName: z.string().trim().min(1).max(200),
  mimeType: z.string().trim(),
  contentBase64: z.string().min(1),
});

const signingSecret = () => env.FILE_SIGNING_SECRET ?? env.JWT_ACCESS_SECRET;

function signDownload(fileId: string, institutionId: string, exp: number): string {
  return crypto
    .createHmac('sha256', signingSecret())
    .update(`${fileId}:${institutionId}:${exp}`)
    .digest('base64url');
}

// POST /api/v1/files — Validate, store privately, save metadata in file_assets + audit_logs.
storageRouter.post('/', authenticate, validateBody(uploadSchema), async (req, res) => {
  const actor = req.actor!;
  const { fileName, mimeType, contentBase64 } = req.body as z.infer<typeof uploadSchema>;

  if (!ALLOWED_MIME.has(mimeType)) {
    throw AppError.badRequest('Unsupported file type. Allowed: PDF, PNG, JPEG, DOCX');
  }
  const buffer = Buffer.from(contentBase64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_BYTES) {
    throw AppError.badRequest('File must be between 1 byte and 10 MB');
  }

  const sanitizedName = path.basename(fileName).replace(/[^a-zA-Z0-9._-]/g, '_');
  const ext = path.extname(sanitizedName).toLowerCase();
  if (!ALLOWED_EXT.has(ext)) {
    throw AppError.badRequest('Unsupported file extension. Allowed: .pdf, .png, .jpg, .jpeg, .docx');
  }
  const storageKey = `${actor.institutionId}/${crypto.randomUUID()}-${sanitizedName}`;

  await scanBufferForMalware(buffer, mimeType);
  await putPrivateObject(storageKey, buffer, mimeType);

  const asset = await withTenantTransaction(actor.institutionId, async (client) => {
    const r = await client.query(
      `INSERT INTO file_assets (institution_id, storage_key, file_name, mime_type, size_bytes, uploaded_by)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, file_name, mime_type, size_bytes, created_at`,
      [actor.institutionId, storageKey, sanitizedName, mimeType, buffer.length, actor.membershipId],
    );
    const row = r.rows[0];
    await writeAudit(client, {
      institutionId: actor.institutionId,
      actorMembershipId: actor.membershipId,
      action: 'FILE_UPLOADED',
      entityType: 'file_asset',
      entityId: row.id,
      newData: { fileName: sanitizedName, mimeType, sizeBytes: buffer.length },
    });
    return row;
  });

  res.status(201).json({ item: asset });
});

// GET /api/v1/files — List file metadata for the user's institution (no private paths exposed).
storageRouter.get('/', authenticate, async (req, res) => {
  const actor = req.actor!;
  const items = await withTenantTransaction(actor.institutionId, async (client) => {
    const r = await client.query(
      `SELECT id, file_name, mime_type, size_bytes, created_at
       FROM file_assets
       WHERE institution_id = $1
       ORDER BY created_at DESC
       LIMIT 100`,
      [actor.institutionId],
    );
    return r.rows;
  });
  res.json({ items });
});

// GET /api/v1/files/:id/signed-url — Issue a 5-minute HMAC-signed download URL.
storageRouter.get('/:id/signed-url', authenticate, async (req, res) => {
  const actor = req.actor!;
  const idCheck = z.string().uuid().safeParse(req.params.id);
  if (!idCheck.success) throw AppError.badRequest('Invalid file ID');

  const asset = await withTenantTransaction(actor.institutionId, async (client) => {
    const r = await client.query(
      'SELECT id, storage_key, file_name FROM file_assets WHERE id = $1 AND institution_id = $2',
      [idCheck.data, actor.institutionId],
    );
    return r.rows[0];
  });
  if (!asset) throw AppError.notFound('File not found');

  if (env.STORAGE_DRIVER === 's3') {
    const url = await getPrivateSignedS3Url(asset.storage_key, asset.file_name, SIGNED_TTL_SECONDS);
    res.json({
      url,
      expiresAt: new Date(Date.now() + SIGNED_TTL_SECONDS * 1000).toISOString(),
    });
    return;
  }

  const exp = Math.floor(Date.now() / 1000) + SIGNED_TTL_SECONDS;
  const sig = signDownload(idCheck.data, actor.institutionId, exp);
  res.json({
    url: `/api/v1/files/${idCheck.data}/download?inst=${encodeURIComponent(actor.institutionId)}&exp=${exp}&sig=${encodeURIComponent(sig)}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  });
});

// DELETE /api/v1/files/:id — Delete private file (Admin/HOD/Teacher) + audit log.
storageRouter.delete('/:id', authenticate, requireRole('TEACHER', 'HOD', 'ADMIN'), async (req, res) => {
  const actor = req.actor!;
  const idCheck = z.string().uuid().safeParse(req.params.id);
  if (!idCheck.success) throw AppError.badRequest('Invalid file ID');

  const deleted = await withTenantTransaction(actor.institutionId, async (client) => {
    const r = await client.query(
      `DELETE FROM file_assets WHERE id = $1 AND institution_id = $2 RETURNING id, storage_key, file_name`,
      [idCheck.data, actor.institutionId],
    );
    if (r.rows.length === 0) throw AppError.notFound('File not found');
    const row = r.rows[0];
    await writeAudit(client, {
      institutionId: actor.institutionId,
      actorMembershipId: actor.membershipId,
      action: 'FILE_DELETED',
      entityType: 'file_asset',
      entityId: row.id,
      oldData: { fileName: row.file_name },
    });
    return row;
  });

  await deletePrivateObject(deleted.storage_key);
  res.json({ message: 'File deleted' });
});

// GET /api/v1/files/:id/download — Verify signed URL signature & expiry, then stream privately.
storageRouter.get('/:id/download', async (req, res) => {
  const idCheck = z.string().uuid().safeParse(req.params.id);
  const instCheck = z.string().uuid().safeParse(req.query.inst);
  const exp = Number(req.query.exp);
  const sig = String(req.query.sig ?? '');

  if (!idCheck.success || !instCheck.success || !Number.isFinite(exp) || !sig) {
    throw AppError.badRequest('Invalid download link');
  }
  if (Math.floor(Date.now() / 1000) > exp) {
    throw AppError.unauthorized('Download link expired');
  }

  const expected = signDownload(idCheck.data, instCheck.data, exp);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw AppError.unauthorized('Invalid download signature');
  }

  const asset = await withTenantTransaction(instCheck.data, async (client) => {
    const r = await client.query(
      'SELECT storage_key, file_name, mime_type FROM file_assets WHERE id = $1 AND institution_id = $2',
      [idCheck.data, instCheck.data],
    );
    return r.rows[0];
  });
  if (!asset) throw AppError.notFound('File not found');

  const content = await readPrivateLocalObject(asset.storage_key).catch(() => {
    throw AppError.notFound('Stored file missing');
  });
  res.setHeader('Content-Type', asset.mime_type);
  res.setHeader('Content-Disposition', `attachment; filename="${asset.file_name}"`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.send(content);
});
