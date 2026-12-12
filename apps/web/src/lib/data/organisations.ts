import type { ClientOrganisation, DemoState, Persona } from '@alias/contracts';
import {
  canSeeOrganisation,
  isStaff,
  requireClientMember,
  requireOrganisationAccess,
  requireSignedIn,
} from './access';
import { DemoError } from './errors';
import { copy, findById, replaceById } from './records';
import { commit, readState } from './store';

/**
 * Client organisations and staff, scoped by the access rules (D2): clients see their
 * organisations, operators their assigned clients, admins every client.
 */

/**
 * The organisations a persona may see: the workspace switcher for a client, the clients list for
 * staff. Defaults to the signed-in persona. Asking for someone else's list needs an admin.
 */
export async function listClientsFor(personaId?: string): Promise<ClientOrganisation[]> {
  const state = readState();
  const signedIn = requireSignedIn(state);
  const persona: Persona = personaId ? findById(state.personas, personaId, 'persona') : signedIn;
  if (persona.id !== signedIn.id && signedIn.role !== 'admin') {
    throw new DemoError('forbidden', "Only an admin can list another person's clients.");
  }
  return copy(state.organisations.filter((org) => canSeeOrganisation(state, persona, org.id)));
}

/** An organisation by id, or `null`. Throws `forbidden` for one the persona may not see. */
export async function getOrganisation(organisationId: string): Promise<ClientOrganisation | null> {
  const state = readState();
  if (!state.organisations.some((organisation) => organisation.id === organisationId)) return null;
  requireOrganisationAccess(state, organisationId);
  return copy(findById(state.organisations, organisationId, 'organisation'));
}

/** Alias staff (operators and admins), for the staff list and "assigned to" columns. Staff only. */
export async function listStaff(): Promise<Persona[]> {
  const state = readState();
  const persona = requireSignedIn(state);
  if (!isStaff(persona)) throw new DemoError('forbidden', 'Only Alias staff can list the staff.');
  return copy(state.personas.filter(isStaff));
}

/**
 * Client owners (role `client`) who own at least one organisation visible to the signed-in staff
 * member (D2). Each returned persona's `organisationIds` is scoped to visible organisations only.
 */
export async function listClientOwners(): Promise<Persona[]> {
  const state = readState();
  const signedIn = requireSignedIn(state);
  if (!isStaff(signedIn)) {
    throw new DemoError('forbidden', 'Only Alias staff can list client owners.');
  }
  const visibleIds = new Set(
    state.organisations
      .filter((org) => canSeeOrganisation(state, signedIn, org.id))
      .map((org) => org.id),
  );
  return copy(
    state.personas
      .filter((candidate) => candidate.role === 'client')
      .map((owner) => ({
        ...owner,
        organisationIds: owner.organisationIds.filter((id) => visibleIds.has(id)),
      }))
      .filter((owner) => owner.organisationIds.length > 0),
  );
}

/** Updates a workspace's business details (client members only). */
export function applyUpdateOrganisation(
  state: DemoState,
  input: { organisationId: string; name: string; city: string; industry: string },
): DemoState {
  requireClientMember(state, input.organisationId);
  const organisation = findById(state.organisations, input.organisationId, 'organisation');
  const name = input.name.trim();
  const city = input.city.trim();
  const industry = input.industry.trim();
  if (!name || !city || !industry) {
    throw new DemoError('invalid_input', 'Business name, city, and industry are required.');
  }
  return {
    ...state,
    organisations: replaceById(state.organisations, { ...organisation, name, city, industry }),
  };
}

export async function updateOrganisation(input: {
  organisationId: string;
  name: string;
  city: string;
  industry: string;
}): Promise<void> {
  commit((state) => applyUpdateOrganisation(state, input));
}
