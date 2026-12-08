export type Point = { x: number; y: number };
export type Size = { width: number; height: number };

export const DRAG_THRESHOLD_PX = 6;
export const EDGE_MARGIN_PX = 16;
export const FLOATING_CHAT_STORAGE_KEY = 'alias-demo:floating-chat-position';

/** Keeps a floating button's top-left corner inside the viewport, `margin` from every edge. */
export function clampPosition(
  position: Point,
  viewport: Size,
  button: Size,
  margin = EDGE_MARGIN_PX,
): Point {
  const maxX = Math.max(margin, viewport.width - button.width - margin);
  const maxY = Math.max(margin, viewport.height - button.height - margin);
  return {
    x: Math.min(Math.max(position.x, margin), maxX),
    y: Math.min(Math.max(position.y, margin), maxY),
  };
}

/** True when the pointer moved farther than `threshold` pixels (a drag rather than a click). */
export function isDrag(start: Point, current: Point, threshold = DRAG_THRESHOLD_PX): boolean {
  return Math.hypot(current.x - start.x, current.y - start.y) > threshold;
}

/** Reads the saved floating position, or `null` if missing, malformed or storage throws. */
export function readSavedPosition(storage: Pick<Storage, 'getItem'> | undefined): Point | null {
  if (!storage) return null;
  try {
    const raw = storage.getItem(FLOATING_CHAT_STORAGE_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (
      typeof parsed === 'object' &&
      parsed !== null &&
      'x' in parsed &&
      'y' in parsed &&
      typeof parsed.x === 'number' &&
      typeof parsed.y === 'number' &&
      Number.isFinite(parsed.x) &&
      Number.isFinite(parsed.y)
    ) {
      return { x: parsed.x, y: parsed.y };
    }
    return null;
  } catch {
    return null;
  }
}

/** Saves the floating position; ignores a storage that throws. */
export function savePosition(storage: Pick<Storage, 'setItem'> | undefined, position: Point): void {
  if (!storage) return;
  try {
    storage.setItem(FLOATING_CHAT_STORAGE_KEY, JSON.stringify(position));
  } catch {
    // Blocked or full storage just means the position is not remembered across reloads.
  }
}
