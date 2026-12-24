import { ServiceUnavailableError } from '../../../shared/errors.js';
import type { Logger } from '../../../shared/logger.js';
import type { ObjectStoragePort } from '../domain/ports.js';
import { createLocalObjectStorage } from './storage-local.js';
import { createR2ObjectStorage } from './storage-r2.js';

export interface ObjectStorageEnvConfig {
  vercelEnv?: 'production' | 'preview' | 'development';
  uploadStorageDriver?: string;
  uploadLocalDir?: string;
  r2AccountId?: string;
  r2AccessKeyId?: string;
  r2SecretAccessKey?: string;
  r2Bucket?: string;
}

function createUnconfiguredStorage(
  reason: string,
  logger?: Pick<Logger, 'error'>,
): ObjectStoragePort {
  let logged = false;

  function fail(): never {
    if (!logged) {
      logged = true;
      logger?.error({ reason }, 'Creative media storage is unavailable');
    }
    throw new ServiceUnavailableError('Image storage is temporarily unavailable.');
  }

  return {
    async putObject() {
      fail();
    },
    async getObject() {
      fail();
    },
    async deleteObject() {
      fail();
    },
  };
}

/**
 * Selects the object storage adapter from env WITHOUT throwing during container startup.
 *
 * - Production is determined strictly by `VERCEL_ENV === 'production'` (never `NODE_ENV`),
 *   so local `next start` builds still use the local disk adapter.
 * - On Vercel production (or when `UPLOAD_STORAGE_DRIVER=r2`), missing R2 variables never fall
 *   back to disk and never crash non-media routes: only media upload/read endpoints return `503`
 *   with one clear log line naming the missing variables.
 */
export function createObjectStorageFromEnv(
  env: ObjectStorageEnvConfig,
  logger?: Pick<Logger, 'error'>,
): ObjectStoragePort {
  const isVercelProduction = env.vercelEnv === 'production';
  const normalizedDriver = env.uploadStorageDriver?.trim().toLowerCase() || undefined;

  if (normalizedDriver !== undefined && normalizedDriver !== 'local' && normalizedDriver !== 'r2') {
    return createUnconfiguredStorage(
      `Invalid UPLOAD_STORAGE_DRIVER="${env.uploadStorageDriver}"; expected "local" or "r2".`,
      logger,
    );
  }

  const wantsR2 = isVercelProduction || normalizedDriver === 'r2';

  if (wantsR2) {
    if (isVercelProduction && normalizedDriver === 'local') {
      return createUnconfiguredStorage(
        'UPLOAD_STORAGE_DRIVER=local is not allowed when VERCEL_ENV=production; configure Cloudflare R2.',
        logger,
      );
    }

    const { r2AccountId, r2AccessKeyId, r2SecretAccessKey, r2Bucket } = env;
    const missing: string[] = [];
    if (!r2AccountId) missing.push('R2_ACCOUNT_ID');
    if (!r2AccessKeyId) missing.push('R2_ACCESS_KEY_ID');
    if (!r2SecretAccessKey) missing.push('R2_SECRET_ACCESS_KEY');
    if (!r2Bucket) missing.push('R2_BUCKET');

    if (missing.length > 0 || !r2AccountId || !r2AccessKeyId || !r2SecretAccessKey || !r2Bucket) {
      return createUnconfiguredStorage(
        `Missing Cloudflare R2 configuration: ${missing.join(', ')}`,
        logger,
      );
    }

    return createR2ObjectStorage({
      accountId: r2AccountId,
      accessKeyId: r2AccessKeyId,
      secretAccessKey: r2SecretAccessKey,
      bucket: r2Bucket,
    });
  }

  return createLocalObjectStorage({ rootDir: env.uploadLocalDir });
}
