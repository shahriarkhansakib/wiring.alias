import fs from 'node:fs/promises';
import path from 'node:path';
import type { ObjectStoragePort } from '../domain/ports.js';

const DEFAULT_LOCAL_UPLOAD_DIR = path.resolve(process.cwd(), '.local-uploads');
const SAFE_STORAGE_KEY_REGEX = /^[a-z0-9/_-]+\.[a-z0-9]+$/i;

function resolveContainedPath(rootDir: string, key: string): string {
  if (!SAFE_STORAGE_KEY_REGEX.test(key) || key.includes('..') || key.startsWith('/')) {
    throw new Error(`Invalid storage key: "${key}"`);
  }
  const resolvedRoot = path.resolve(rootDir);
  const target = path.resolve(resolvedRoot, key);
  const relative = path.relative(resolvedRoot, target);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`Storage key escapes root directory: "${key}"`);
  }
  return target;
}

export function createLocalObjectStorage(options: { rootDir?: string } = {}): ObjectStoragePort {
  const rootDir = path.resolve(options.rootDir ?? DEFAULT_LOCAL_UPLOAD_DIR);

  return {
    async putObject({ key, body }) {
      const target = resolveContainedPath(rootDir, key);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, body);
    },

    async getObject(key) {
      const target = resolveContainedPath(rootDir, key);
      try {
        const buffer = await fs.readFile(target);
        return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
          return null;
        }
        throw error;
      }
    },

    async deleteObject(key) {
      const target = resolveContainedPath(rootDir, key);
      try {
        await fs.unlink(target);
      } catch (error) {
        if (error && typeof error === 'object' && 'code' in error && error.code === 'ENOENT') {
          return;
        }
        throw error;
      }
    },
  };
}
