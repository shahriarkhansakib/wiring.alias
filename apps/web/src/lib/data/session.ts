import type { DemoState, Persona, PrincipalType } from '@alias/contracts';
import { FARZANA_EMAIL, NUSRAT_EMAIL, TANVIR_EMAIL, VIEW_AS_PERSONA_IDS } from '@/mocks/personas';
import { requireOrganisationAccess, requireSignedIn, sessionPersona } from './access';
import { DemoError } from './errors';
import { copy, replaceById } from './records';
import { sessionFor } from './session-rules';
import { commit, readState } from './store';

/**
 * Who is using the demo: fake sign-in, sign-out and the workspace switcher. Signing in creates no
 * records, so it doesn't move the demo clock.
 */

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

/**
 * Keeps the demo store's active persona aligned with the real backend session until B2–B5
 * replace mock data with database tables.
 */
export async function syncDemoSessionForPrincipal(
  principalType: PrincipalType | null,
  platformRoleKey: string | null = null,
): Promise<void> {
  const current = sessionPersona(readState());
  if (principalType === null) {
    if (current !== null) commit(applySignOut);
    return;
  }
  if (principalType === 'user') {
    if (current?.role !== 'client') {
      commit((state) => applySignIn(state, { email: FARZANA_EMAIL }));
    }
    return;
  }
  const targetRole = platformRoleKey === 'super_admin' ? 'admin' : 'operator';
  const targetEmail = platformRoleKey === 'super_admin' ? NUSRAT_EMAIL : TANVIR_EMAIL;
  if (current?.role !== targetRole) {
    commit((state) => applySignIn(state, { email: targetEmail }));
  }
}

/** The workspace switcher: pick one of the signed-in persona's organisations. */
export async function selectOrganisation(input: { organisationId: string }): Promise<void> {
  commit((state) => applySelectOrganisation(state, input));
}

/** Updates the signed-in persona's name and email in the demo store. */
export function applyUpdateProfile(
  state: DemoState,
  input: { name: string; email: string },
): DemoState {
  const persona = requireSignedIn(state);
  const name = input.name.trim();
  const email = input.email.trim();
  if (!name || !email) {
    throw new DemoError('invalid_input', 'Name and email are required.');
  }
  const updated: Persona = { ...persona, name, email };
  return {
    ...state,
    personas: replaceById(state.personas, updated),
  };
}

export async function updateProfile(input: { name: string; email: string }): Promise<void> {
  commit((state) => applyUpdateProfile(state, input));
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
