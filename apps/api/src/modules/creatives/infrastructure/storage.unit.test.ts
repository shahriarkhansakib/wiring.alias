import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { CREATIVE_MEDIA_MAX_BYTES } from '@alias/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceUnavailableError } from '../../../shared/errors.js';
import { createObjectStorageFromEnv } from './storage-factory.js';
import { createLocalObjectStorage } from './storage-local.js';
import { isR2NoSuchKeyError } from './storage-r2.js';

const tempDirs: string[] = [];

async function makeTempDir(): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'alias-media-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => fs.rm(dir, { recursive: true, force: true })));
});

describe('creative object storage', () => {
  describe('happy paths', () => {
    it('stores, reads, and deletes objects on local disk', async () => {
      const rootDir = await makeTempDir();
      const storage = createLocalObjectStorage({ rootDir });
      const key = 'orgs/11111111-1111-4111-8111-111111111111/media/test-id.png';
      const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);

      await storage.putObject({ key, body: bytes, contentType: 'image/png' });
      const read = await storage.getObject(key);
      expect(read).toEqual(bytes);

      await storage.deleteObject(key);
      expect(await storage.getObject(key)).toBeNull();
    });

    it('uses local disk when VERCEL_ENV is unset (including local NODE_ENV=production)', async () => {
      const rootDir = await makeTempDir();
      const storage = createObjectStorageFromEnv({
        vercelEnv: undefined,
        uploadLocalDir: rootDir,
      });
      const key = 'orgs/org-a/media/local-ok.png';
      await storage.putObject({
        key,
        body: new Uint8Array([1, 2, 3]),
        contentType: 'image/png',
      });
      expect(await storage.getObject(key)).toEqual(new Uint8Array([1, 2, 3]));
    });
  });

  describe('edge cases', () => {
    it('round-trips a file exactly at the 4 MiB limit and ignores deleting missing keys', async () => {
      const rootDir = await makeTempDir();
      const storage = createLocalObjectStorage({ rootDir });
      const key = 'orgs/org-a/media/max-size.png';
      const payload = new Uint8Array(CREATIVE_MEDIA_MAX_BYTES);
      payload[0] = 0x89;
      payload[payload.length - 1] = 0x42;

      await storage.putObject({ key, body: payload, contentType: 'image/png' });
      const read = await storage.getObject(key);
      expect(read?.byteLength).toBe(CREATIVE_MEDIA_MAX_BYTES);
      await expect(storage.deleteObject('orgs/org-a/media/missing.png')).resolves.toBeUndefined();
    });
  });

  describe('error cases', () => {
    it('rejects path-traversal storage keys on local disk', async () => {
      const rootDir = await makeTempDir();
      const storage = createLocalObjectStorage({ rootDir });
      await expect(
        storage.putObject({
          key: '../escape.png',
          body: new Uint8Array([1]),
          contentType: 'image/png',
        }),
      ).rejects.toThrow(/Invalid storage key/);
    });

    it('fails with 503 and logs once naming missing R2 vars when VERCEL_ENV=production (never falling back to disk)', async () => {
      const logger = { error: vi.fn() };
      const storage = createObjectStorageFromEnv(
        {
          vercelEnv: 'production',
          r2AccountId: 'acc-123',
        },
        logger,
      );

      await expect(
        storage.putObject({
          key: 'orgs/org-a/media/x.png',
          body: new Uint8Array([1]),
          contentType: 'image/png',
        }),
      ).rejects.toBeInstanceOf(ServiceUnavailableError);
      await expect(storage.getObject('orgs/org-a/media/x.png')).rejects.toBeInstanceOf(
        ServiceUnavailableError,
      );
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(logger.error.mock.calls[0]?.[0]?.reason).toContain('R2_ACCESS_KEY_ID');
      expect(logger.error.mock.calls[0]?.[0]?.reason).toContain('R2_SECRET_ACCESS_KEY');
      expect(logger.error.mock.calls[0]?.[0]?.reason).toContain('R2_BUCKET');
    });

    it('refuses UPLOAD_STORAGE_DRIVER=local when VERCEL_ENV=production', async () => {
      const logger = { error: vi.fn() };
      const storage = createObjectStorageFromEnv(
        {
          vercelEnv: 'production',
          uploadStorageDriver: 'local',
        },
        logger,
      );

      await expect(storage.getObject('orgs/org-a/media/x.png')).rejects.toBeInstanceOf(
        ServiceUnavailableError,
      );
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(logger.error.mock.calls[0]?.[0]?.reason).toContain('UPLOAD_STORAGE_DRIVER=local');
    });

    it('treats empty UPLOAD_STORAGE_DRIVER as unset and returns 503 for unknown driver values', async () => {
      const rootDir = await makeTempDir();
      const emptyDriver = createObjectStorageFromEnv({
        uploadStorageDriver: '',
        uploadLocalDir: rootDir,
      });
      await expect(
        emptyDriver.putObject({
          key: 'orgs/org-a/media/empty-driver.png',
          body: new Uint8Array([1, 2]),
          contentType: 'image/png',
        }),
      ).resolves.toBeUndefined();

      const logger = { error: vi.fn() };
      const typoDriver = createObjectStorageFromEnv({ uploadStorageDriver: 'r3' }, logger);
      await expect(typoDriver.getObject('orgs/org-a/media/x.png')).rejects.toBeInstanceOf(
        ServiceUnavailableError,
      );
      expect(logger.error).toHaveBeenCalledTimes(1);
      expect(logger.error.mock.calls[0]?.[0]?.reason).toContain('r3');
    });

    it('treats only NoSuchKey as missing in R2, not generic HTTP 404 such as NoSuchBucket', () => {
      expect(isR2NoSuchKeyError({ name: 'NoSuchKey', $metadata: { httpStatusCode: 404 } })).toBe(
        true,
      );
      expect(isR2NoSuchKeyError({ Code: 'NoSuchKey' })).toBe(true);
      expect(isR2NoSuchKeyError({ name: 'NoSuchBucket', $metadata: { httpStatusCode: 404 } })).toBe(
        false,
      );
      expect(isR2NoSuchKeyError({ $metadata: { httpStatusCode: 404 } })).toBe(false);
    });
  });
});
