import type { ApprovalSide, DemoState, Persona } from '@alias/contracts';
import { DemoError } from './errors';
import { findById } from './records';

/**
 * Who may see and change what (D2 in docs/screen-map.md). Every read and action calls one of these
 * first, so the rules hold in the data layer, not only in the UI:
 *
 * - a **client** sees only the organisations they belong to;
 * - an **operator** sees only the organisations they are assigned to;
 * - an **admin** sees every organisation.
 *
 * A visitor's intake conversation has no organisation yet; any staff member may see it (it is a
 * new lead), and so may the signed-out visitor.
 */

/** The signed-in persona, or `null` when nobody is signed in. */
export function sessionPersona(state: DemoState): Persona | null {
  const { personaId } = state.session;
  if (personaId === null) return null;
  return state.personas.find((persona) => persona.id === personaId) ?? null;
}

export function requireSignedIn(state: DemoState): Persona {
  const persona = sessionPersona(state);
  if (!persona) throw new DemoError('not_signed_in', 'Sign in first.');
  return persona;
}

export function isStaff(persona: Persona): boolean {
  return persona.role === 'operator' || persona.role === 'admin';
}

/** May this persona see this organisation's data? */
export function canSeeOrganisation(
  state: DemoState,
  persona: Persona,
  organisationId: string,
): boolean {
  if (persona.role === 'admin') return true;
  if (persona.role === 'client') return persona.organisationIds.includes(organisationId);
  const organisation = state.organisations.find((candidate) => candidate.id === organisationId);
  return organisation?.assignedStaffIds.includes(persona.id) ?? false;
}

/** The signed-in persona, if they may see the organisation; otherwise a typed error. */
export function requireOrganisationAccess(state: DemoState, organisationId: string): Persona {
  const persona = requireSignedIn(state);
  findById(state.organisations, organisationId, 'organisation');
  if (!canSeeOrganisation(state, persona, organisationId)) {
    throw new DemoError(
      'forbidden',
      `${persona.name} has no access to organisation "${organisationId}".`,
    );
  }
  return persona;
}

/** The signed-in staff member (operator or admin) with access to the organisation. */
export function requireStaff(state: DemoState, organisationId: string | null): Persona {
  const persona = requireSignedIn(state);
  if (!isStaff(persona)) {
    throw new DemoError('forbidden', 'Only Alias staff can do this.');
  }
  if (organisationId !== null) requireOrganisationAccess(state, organisationId);
  return persona;
}

/** The signed-in client who belongs to the organisation. */
export function requireClientMember(state: DemoState, organisationId: string): Persona {
  const persona = requireOrganisationAccess(state, organisationId);
  if (persona.role !== 'client') {
    throw new DemoError('forbidden', 'Only a member of the client organisation can do this.');
  }
  return persona;
}

/** The signed-in persona, if they may decide on this side of an approval for the organisation. */
export function requireSide(state: DemoState, side: ApprovalSide, organisationId: string): Persona {
  return side === 'staff'
    ? requireStaff(state, organisationId)
    : requireClientMember(state, organisationId);
}
