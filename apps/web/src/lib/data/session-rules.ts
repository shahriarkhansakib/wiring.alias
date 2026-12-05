import type { DemoSession, DemoState, Persona } from '@alias/contracts';
import { canSeeOrganisation } from './access';

/**
 * Pure rules for the session (who is signed in, which workspace is selected). They live apart
 * from `session.ts` because the store needs them too, and `session.ts` imports the store.
 */

/** The organisation a persona starts in: their first one (clients), none (staff). */
function defaultOrganisationFor(persona: Persona): string | null {
  return persona.role === 'client' ? (persona.organisationIds[0] ?? null) : null;
}

/**
 * The session for `persona`, keeping `preferredOrganisationId` when the persona may see it
 * (so switching persona or resetting the demo doesn't lose the workspace for no reason).
 */
export function sessionFor(
  state: DemoState,
  persona: Persona | null,
  preferredOrganisationId: string | null,
): DemoSession {
  if (!persona) return { personaId: null, selectedOrganisationId: null };
  const keepsPreferred =
    preferredOrganisationId !== null &&
    state.organisations.some((organisation) => organisation.id === preferredOrganisationId) &&
    canSeeOrganisation(state, persona, preferredOrganisationId);
  return {
    personaId: persona.id,
    selectedOrganisationId: keepsPreferred
      ? preferredOrganisationId
      : defaultOrganisationFor(persona),
  };
}

/**
 * `session` made valid for `state`: signed out when its persona no longer exists there, and back
 * to the persona's default workspace when they can't see the selected one any more. Used when a
 * tab's own session meets shared demo data that another tab (or a reset) changed.
 */
export function keepValidSession(state: DemoState, session: DemoSession): DemoSession {
  const persona = state.personas.find((candidate) => candidate.id === session.personaId) ?? null;
  return sessionFor(state, persona, session.selectedOrganisationId);
}
