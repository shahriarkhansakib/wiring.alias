/** A made-up origin, used only to resolve a path the way a browser does. */
const APP_ORIGIN = 'https://app.invalid';

/**
 * Returns `raw` only when it is a plain path inside this app; anything else returns `null`, so the
 * auth pages fall back to the default page. The URL parser decides, because browsers clean up a
 * value before they use it: they drop tabs and line breaks, read `\` as `/` and resolve `..`.
 */
export function sanitizeNextPath(raw: string | string[] | null | undefined): string | null {
  const value = Array.isArray(raw) ? raw[0] : raw;
  if (typeof value !== 'string') return null;
  // No link of ours contains control characters or a backslash.
  if (/[\p{Cc}\\]/u.test(value)) return null;
  const path = value.trim();
  if (!path.startsWith('/')) return null;

  if (!URL.canParse(path, APP_ORIGIN)) return null;
  const url = new URL(path, APP_ORIGIN);
  // The second check covers `/..//host`, which resolves to a path that starts with `//`.
  if (url.origin !== APP_ORIGIN || url.pathname.startsWith('//')) return null;
  return path;
}

/** Appends `?next=<encoded>` to `basePath` when `nextPath` is a valid safe relative path. */
export function withNextParam(basePath: string, nextPath: string | null | undefined): string {
  const safe = sanitizeNextPath(nextPath);
  if (!safe) return basePath;
  return `${basePath}?next=${encodeURIComponent(safe)}`;
}
