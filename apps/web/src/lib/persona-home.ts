import type { AccessContextResponse, PrincipalType } from '@alias/contracts';

/** Who is using the app: a client, or Alias staff (`operator`), or an Alias super admin (`admin`). */
export type AppRole = 'client' | 'operator' | 'admin';

/** Where the access guards send anyone who is not signed in. */
export const SIGN_IN_PATH = '/sign-in';

/** Where new users create an account. */
export const SIGN_UP_PATH = '/sign-up';

/**
 * A persona's home (docs/screen-map.md, Navigation): clients land on `/app`, operators and admins
 * on `/admin`, and someone signed out on the landing page.
 */
export function homeFor(role: AppRole | null): string {
  if (role === 'client') return '/app';
  if (role === 'operator' || role === 'admin') return '/admin';
  return '/';
}

/** Landing route for an authenticated principal type from `/api/v1/access-context`. */
export function homeForPrincipal(principalType: PrincipalType | null): string {
  if (principalType === 'user') return '/app';
  if (principalType === 'admin') return '/admin';
  return '/';
}

/** Maps a real `AccessContextResponse` to the UI's role union for guards and menus. */
export function roleFromAccess(access: AccessContextResponse): AppRole {
  if (access.principalType === 'user') return 'client';
  return access.platformRoleKey === 'super_admin' ? 'admin' : 'operator';
}
