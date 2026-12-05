import type { DemoState, Persona } from '@alias/contracts';
import { VIEW_AS_PERSONA_IDS } from '@/mocks/personas';
import { canSeeOrganisation, requireOrganisationAccess, sessionPersona } from './access';
import { DemoError } from './errors';
import { copy } from './records';
import { commit, readState } from './store';

/**
 * Who is using the demo: fake sign-in, sign-out and the workspace switcher. Signing in creates no
 * records, so it doesn't move the demo clock.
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
): DemoState['session'] {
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

// ── Pure transitions ────────────────────────────────────────────────────────────────────────

export function applySignIn(state: DemoState, input: { email: string }): DemoState {
  const email = input.email.trim().toLowerCase();
  const persona = state.personas.find((candidate) => candidate.email.toLowerCase() === email);
  if (!persona)
    throw new DemoError('unknown_email', `No demo persona signs in as "${input.email}".`);
  return { ...state, session: sessionFor(state, persona, state.session.selectedOrganisationId) };
}

export function applySignOut(state: DemoState): DemoState {
  return { ...state, session: { personaId: null, selectedOrganisationId: null } };
}

export function applySelectOrganisation(
  state: DemoState,
  input: { organisationId: string },
): DemoState {
  requireOrganisationAccess(state, input.organisationId);
  return {
    ...state,
    session: { ...state.session, selectedOrganisationId: input.organisationId },
  };
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────

/** Fake sign-in by email (`/sign-in`). Throws `unknown_email` for an email no persona has. */
export async function signIn(input: { email: string }): Promise<void> {
  commit((state) => applySignIn(state, input));
}

export async function signOut(): Promise<void> {
  commit(applySignOut);
}

/** The workspace switcher: pick one of the signed-in persona's organisations. */
export async function selectOrganisation(input: { organisationId: string }): Promise<void> {
  commit((state) => applySelectOrganisation(state, input));
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

export type Session = { persona: Persona | null; selectedOrganisationId: string | null };

/** The signed-in persona (or `null`) and the selected organisation. */
export async function getSession(): Promise<Session> {
  const state = readState();
  return copy({
    persona: sessionPersona(state),
    selectedOrganisationId: state.session.selectedOrganisationId,
  });
}

/** The personas offered in "View as" and on `/sign-in`: client owner, operator, admin. */
export async function listDemoPersonas(): Promise<Persona[]> {
  const { personas } = readState();
  return copy(VIEW_AS_PERSONA_IDS.flatMap((id) => personas.filter((persona) => persona.id === id)));
}
