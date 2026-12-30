// storage.adapter.ts - private storage adapter supporting local disk (dev) and
// S3-compatible private buckets (Cloudflare R2 / AWS S3 / Supabase Storage S3) in production.
import fs from 'node:fs/promises';
import path from 'node:path';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { env } from '../../config/env';
import { AppError } from '../../lib/errors';

let s3Client: S3Client | null = null;

function getS3(): S3Client {
  if (!env.S3_BUCKET || !env.S3_ACCESS_KEY_ID || !env.S3_SECRET_ACCESS_KEY) {
    throw AppError.badRequest('S3 storage requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY');
  }
  if (!s3Client) {
    s3Client = new S3Client({
      region: env.S3_REGION ?? 'auto',
      endpoint: env.S3_ENDPOINT || undefined,
      forcePathStyle: Boolean(env.S3_ENDPOINT),
      credentials: {
        accessKeyId: env.S3_ACCESS_KEY_ID,
        secretAccessKey: env.S3_SECRET_ACCESS_KEY,
      },
    });
  }
  return s3Client;
}

export function safeLocalPath(storageKey: string): string {
  const root = path.resolve(env.STORAGE_DIR);
  const full = path.resolve(root, storageKey);
  if (!full.startsWith(root + path.sep)) {
    throw AppError.badRequest('Invalid storage path');
  }
  return full;
}

// Hook for optional AV/malware scanning integration (e.g. ClamAV daemon or cloud scanner).
export async function scanBufferForMalware(_buffer: Buffer, _mimeType: string): Promise<void> {
  // No-op hook until AV scanner service is attached.
}

export async function putPrivateObject(storageKey: string, buffer: Buffer, mimeType: string): Promise<void> {
  if (env.STORAGE_DRIVER === 'local') {
    const dest = safeLocalPath(storageKey);
    await fs.mkdir(path.dirname(dest), { recursive: true });
    await fs.writeFile(dest, buffer);
    return;
  }
  await getS3().send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET!,
      Key: storageKey,
      Body: buffer,
      ContentType: mimeType,
    }),
  );
}

export async function getPrivateSignedS3Url(storageKey: string, fileName: string, ttlSeconds: number): Promise<string> {
  return getSignedUrl(
    getS3(),
    new GetObjectCommand({
      Bucket: env.S3_BUCKET!,
      Key: storageKey,
      ResponseContentDisposition: `attachment; filename="${fileName}"`,
    }),
    { expiresIn: ttlSeconds },
  );
}

export async function readPrivateLocalObject(storageKey: string): Promise<Buffer> {
  return fs.readFile(safeLocalPath(storageKey));
}

export async function deletePrivateObject(storageKey: string): Promise<void> {
  if (env.STORAGE_DRIVER === 'local') {
    await fs.unlink(safeLocalPath(storageKey)).catch(() => undefined);
    return;
  }
  await getS3().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET!, Key: storageKey }));
}
