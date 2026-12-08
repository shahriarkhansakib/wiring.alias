import { describe, expect, it } from 'vitest';
import {
  clampPosition,
  DRAG_THRESHOLD_PX,
  EDGE_MARGIN_PX,
  FLOATING_CHAT_STORAGE_KEY,
  isDrag,
  readSavedPosition,
  savePosition,
} from './floating-position';

const VIEWPORT = { width: 1280, height: 800 };
const BUTTON = { width: 48, height: 48 };

function memoryStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('happy paths', () => {
  it('returns a position already inside the viewport unchanged', () => {
    expect(clampPosition({ x: 200, y: 300 }, VIEWPORT, BUTTON)).toEqual({ x: 200, y: 300 });
  });

  it('treats pointer movement above the threshold as a drag', () => {
    expect(isDrag({ x: 100, y: 100 }, { x: 100 + DRAG_THRESHOLD_PX + 1, y: 100 })).toBe(true);
    expect(isDrag({ x: 100, y: 100 }, { x: 105, y: 105 })).toBe(true);
  });

  it('saves and reads back a position', () => {
    const storage = memoryStorage();
    savePosition(storage, { x: 40, y: 120 });
    expect(readSavedPosition(storage)).toEqual({ x: 40, y: 120 });
  });
});

describe('edge cases', () => {
  it('clamps positions past every edge to the edge plus the margin', () => {
    expect(clampPosition({ x: -50, y: -20 }, VIEWPORT, BUTTON)).toEqual({
      x: EDGE_MARGIN_PX,
      y: EDGE_MARGIN_PX,
    });
    expect(clampPosition({ x: 2000, y: 1500 }, VIEWPORT, BUTTON)).toEqual({
      x: VIEWPORT.width - BUTTON.width - EDGE_MARGIN_PX,
      y: VIEWPORT.height - BUTTON.height - EDGE_MARGIN_PX,
    });
  });

  it('keeps the button at the margin when the viewport is smaller than the button', () => {
    expect(clampPosition({ x: 100, y: 100 }, { width: 32, height: 32 }, BUTTON)).toEqual({
      x: EDGE_MARGIN_PX,
      y: EDGE_MARGIN_PX,
    });
  });

  it('treats movement of exactly the threshold as a click, not a drag', () => {
    expect(isDrag({ x: 100, y: 100 }, { x: 100 + DRAG_THRESHOLD_PX, y: 100 })).toBe(false);
    expect(isDrag({ x: 100, y: 100 }, { x: 100, y: 100 })).toBe(false);
  });

  it('returns null when the saved value is missing, malformed JSON or non-numeric', () => {
    expect(readSavedPosition(memoryStorage())).toBeNull();
    expect(readSavedPosition(memoryStorage({ [FLOATING_CHAT_STORAGE_KEY]: '{bad' }))).toBeNull();
    expect(
      readSavedPosition(memoryStorage({ [FLOATING_CHAT_STORAGE_KEY]: '{"x":"10","y":20}' })),
    ).toBeNull();
    expect(
      readSavedPosition(memoryStorage({ [FLOATING_CHAT_STORAGE_KEY]: '{"x":null,"y":20}' })),
    ).toBeNull();
  });
});

describe('error cases', () => {
  it('does not throw when storage throws on read or write', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(readSavedPosition(broken)).toBeNull();
    expect(() => savePosition(broken, { x: 20, y: 20 })).not.toThrow();
  });

  it('handles undefined storage safely (server render)', () => {
    expect(readSavedPosition(undefined)).toBeNull();
    expect(() => savePosition(undefined, { x: 20, y: 20 })).not.toThrow();
  });
});
