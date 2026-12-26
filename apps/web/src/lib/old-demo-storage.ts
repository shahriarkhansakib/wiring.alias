/**
 * The prototype kept its demo data in the browser until issue #152. Nothing reads it any more, so
 * this only frees the space. Delete this file once those browsers have been opened again.
 */
const OLD_KEY_PREFIX = 'alias-demo:';

/** Removes every key the demo wrote, and nothing else. */
export function removeOldDemoStorage(storage: Storage): void {
  const keys = Array.from({ length: storage.length }, (_, index) => storage.key(index));
  for (const key of keys) {
    if (key?.startsWith(OLD_KEY_PREFIX)) storage.removeItem(key);
  }
}
