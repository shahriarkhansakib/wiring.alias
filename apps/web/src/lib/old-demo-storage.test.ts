import { describe, expect, it } from 'vitest';
import { removeOldDemoStorage } from './old-demo-storage';

function storageWith(entries: Record<string, string>): Storage {
  const map = new Map(Object.entries(entries));
  return {
    get length() {
      return map.size;
    },
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => void map.set(key, value),
    removeItem: (key) => void map.delete(key),
    clear: () => map.clear(),
  };
}

describe('removeOldDemoStorage', () => {
  describe('happy paths', () => {
    it('removes every demo key and keeps the rest', () => {
      const storage = storageWith({
        'alias-demo:v1': '{}',
        theme: 'dark',
        'alias-demo:toolbar-collapsed': 'true',
        'alias-demo:v1:session': '{}',
      });
      removeOldDemoStorage(storage);
      expect(storage.length).toBe(1);
      expect(storage.getItem('theme')).toBe('dark');
    });
  });

  describe('edge cases', () => {
    it('does nothing when there is nothing to remove', () => {
      const storage = storageWith({ 'alias:sidebar-width': '224' });
      removeOldDemoStorage(storage);
      expect(storage.length).toBe(1);
    });
  });

  describe('error cases', () => {
    it('lets a blocked storage throw, for the caller to handle', () => {
      const blocked = {
        get length(): number {
          throw new Error('blocked');
        },
      } as Storage;
      expect(() => removeOldDemoStorage(blocked)).toThrow('blocked');
    });
  });
});
