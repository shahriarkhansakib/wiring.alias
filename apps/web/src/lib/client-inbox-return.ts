/**
 * Remembers the last non-Inbox client route in `sessionStorage` so the full-screen Client Inbox
 * (`/app/chat`) can return the user to whichever `/app/*` page (including query parameters) they
 * navigated from, with a safe fallback to `/app` (Home).
 */

export const CLIENT_INBOX_RETURN_KEY = 'alias.clientInboxReturnPath';

export type ClientReturnLabelKey = 'home' | 'campaign' | 'settings' | 'history' | 'default';

/** Accepts only relative `/app` routes outside `/app/chat` (no external or admin URLs). */
export function isValidClientReturnPath(path: string): boolean {
  if (!path.startsWith('/app')) return false;
  if (path.startsWith('//')) return false;
  const pathname = path.split(/[?#]/, 1)[0] ?? '';
  if (pathname === '/app') return true;
  if (!pathname.startsWith('/app/')) return false;
  if (pathname === '/app/chat' || pathname.startsWith('/app/chat/')) return false;
  return true;
}

/** Saves `path` as the return destination when it is a valid non-Inbox client route. */
export function recordClientReturnPath(path: string): void {
  if (!isValidClientReturnPath(path)) return;
  try {
    window.sessionStorage.setItem(CLIENT_INBOX_RETURN_KEY, path);
  } catch {
    // Ignore storage errors (private mode / blocked storage); fallback to `/app`.
  }
}

/** Reads the last non-Inbox client route, falling back to `/app` when missing or invalid. */
export function readClientReturnPath(): string {
  try {
    const stored = window.sessionStorage.getItem(CLIENT_INBOX_RETURN_KEY);
    if (stored && isValidClientReturnPath(stored)) {
      return stored;
    }
  } catch {
    // Ignore storage errors; fallback to `/app`.
  }
  return '/app';
}

/** Picks the contextual translation key under `clientChat.returnTo` for a validated return path. */
export function returnLabelKeyFor(path: string): ClientReturnLabelKey {
  const pathname = path.split(/[?#]/, 1)[0] ?? '';
  if (pathname === '/app') return 'home';
  if (pathname === '/app/campaigns' || pathname.startsWith('/app/campaigns/')) return 'campaign';
  if (pathname === '/app/settings' || pathname.startsWith('/app/settings/')) return 'settings';
  if (pathname === '/app/history' || pathname.startsWith('/app/history/')) return 'history';
  return 'default';
}
