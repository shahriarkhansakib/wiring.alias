import type { ClientOrganisation, Persona } from '@alias/contracts';
import { canSeeOrganisation, isStaff, requireOrganisationAccess, requireSignedIn } from './access';
import { DemoError } from './errors';
import { copy, findById } from './records';
import { readState } from './store';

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
