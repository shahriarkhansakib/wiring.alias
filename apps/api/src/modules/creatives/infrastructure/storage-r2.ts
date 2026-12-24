import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import type { ObjectStoragePort } from '../domain/ports.js';

export interface R2StorageConfig {
  accountId: string;
  accessKeyId: string;
  secretAccessKey: string;
  bucket: string;
}

/**
 * Returns true only for missing object keys (`NoSuchKey`). Does NOT match arbitrary HTTP 404s
 * (such as `NoSuchBucket` from a misconfigured bucket name), so setup mistakes surface as 503.
 */
export function isR2NoSuchKeyError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const candidate = error as {
    name?: string;
    Code?: string;
  };
  return candidate.name === 'NoSuchKey' || candidate.Code === 'NoSuchKey';
}

function isNotFoundError(error: unknown): boolean {
  return isR2NoSuchKeyError(error);
}

/**
 * S3-compatible Cloudflare R2 adapter using a private bucket.
 * Disables mandatory default CRC32 checksum headers so AWS SDK v3 works cleanly with R2.
 */
export function createR2ObjectStorage(config: R2StorageConfig): ObjectStoragePort {
  const client = new S3Client({
    region: 'auto',
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

  return {
    async putObject({ key, body, contentType }) {
      await client.send(
        new PutObjectCommand({
          Bucket: config.bucket,
          Key: key,
          Body: body,
          ContentType: contentType,
        }),
      );
    },

    async getObject(key) {
      try {
        const result = await client.send(
          new GetObjectCommand({
            Bucket: config.bucket,
            Key: key,
          }),
        );
        if (!result.Body) {
          return null;
        }
        return await result.Body.transformToByteArray();
      } catch (error) {
        if (isNotFoundError(error)) {
          return null;
        }
        throw error;
      }
    },

    async deleteObject(key) {
      try {
        await client.send(
          new DeleteObjectCommand({
            Bucket: config.bucket,
            Key: key,
          }),
        );
      } catch (error) {
        if (isNotFoundError(error)) {
          return;
        }
        throw error;
      }
    },
  };
}
