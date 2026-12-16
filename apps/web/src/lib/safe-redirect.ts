/**
 * Returns `raw` only when it is a safe same-origin relative path (starts with `/`, not `//` or
 * `/\`). Anything else returns `null` so auth pages never perform open redirects.
 */
export function sanitizeNextPath(raw: string | string[] | null | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  if (/[\r\n]/.test(value)) return null;
  const trimmed = value.trim();
  if (!trimmed.startsWith('/')) return null;
  if (trimmed.startsWith('//') || trimmed.startsWith('/\\')) return null;
  return trimmed;
}

/** Appends `?next=<encoded>` to `basePath` when `nextPath` is a valid safe relative path. */
export function withNextParam(basePath: string, nextPath: string | null | undefined): string {
  const safe = sanitizeNextPath(nextPath);
  if (!safe) return basePath;
  return `${basePath}?next=${encodeURIComponent(safe)}`;
}
