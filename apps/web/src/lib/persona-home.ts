import type { Persona } from '@alias/contracts';

/** Where the access guards send anyone who may not see the area they opened. */
export const SIGN_IN_PATH = '/sign-in';

/**
 * A persona's home (docs/screen-map.md, Navigation): clients land on `/app`, operators and admins
 * on `/admin`, and someone signed out on the landing page.
 */
export function homeFor(role: Persona['role'] | null): string {
  if (role === 'client') return '/app';
  if (role === 'operator' || role === 'admin') return '/admin';
  return '/';
}
