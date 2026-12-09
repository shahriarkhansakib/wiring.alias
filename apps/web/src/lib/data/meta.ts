import type { DemoState, MetaConnection } from '@alias/contracts';
import { fakeAdAccounts } from '@/mocks/organisations';
import { requireClientMember, requireOrganisationAccess } from './access';
import { DemoError } from './errors';
import { copy, tick } from './records';
import { commit, readState } from './store';

/**
 * The client's (simulated) Meta connection. Alias runs ads on the client's **own** ad account, so
 * a client member connects it from Settings; it is always available there (D9), and publishing
 * is blocked until it is connected.
 */

/** The organisation's connection record; every organisation has one (`not_found` otherwise). */
export function metaConnectionOf(state: DemoState, organisationId: string): MetaConnection {
  const connection = state.metaConnections.find((c) => c.organisationId === organisationId);
  if (!connection) {
    throw new DemoError(
      'not_found',
      `Organisation "${organisationId}" has no Meta connection record.`,
    );
  }
  return connection;
}

/** Is the organisation's Meta ad account connected? (Used by publishing.) */
export function isMetaConnected(state: DemoState, organisationId: string): boolean {
  return metaConnectionOf(state, organisationId).status === 'connected';
}

// ── Pure transitions ────────────────────────────────────────────────────────────────────────

/**
 * The simulated consent step: connects the ad account the client picked, which must be one Meta
 * offers for the organisation (`listMetaAdAccounts`: in the demo, its one fake account and Page).
 */
export function applyConnectMeta(
  state: DemoState,
  input: { organisationId: string; adAccountId: string },
): DemoState {
  const persona = requireClientMember(state, input.organisationId);
  if (isMetaConnected(state, input.organisationId)) {
    throw new DemoError('invalid_transition', 'Meta is already connected for this organisation.');
  }
  const account = fakeAdAccounts[input.organisationId];
  if (account?.adAccountId !== input.adAccountId) {
    throw new DemoError(
      'not_found',
      `Ad account "${input.adAccountId}" is not offered for organisation "${input.organisationId}".`,
    );
  }
  const { state: ticked, now } = tick(state);
  const connected: MetaConnection = {
    organisationId: input.organisationId,
    status: 'connected',
    ...account,
    connectedAt: now,
    connectedBy: persona.id,
  };
  return {
    ...ticked,
    metaConnections: ticked.metaConnections.map((c) =>
      c.organisationId === input.organisationId ? connected : c,
    ),
  };
}

// ── Actions ─────────────────────────────────────────────────────────────────────────────────

export async function connectMeta(input: {
  organisationId: string;
  adAccountId: string;
}): Promise<void> {
  commit((state) => applyConnectMeta(state, input));
}

/** Disconnects the organisation's Meta ad account (client members only). */
export function applyDisconnectMeta(
  state: DemoState,
  input: { organisationId: string },
): DemoState {
  requireClientMember(state, input.organisationId);
  if (!isMetaConnected(state, input.organisationId)) {
    throw new DemoError('invalid_transition', 'Meta is not connected for this organisation.');
  }
  const disconnected: MetaConnection = {
    organisationId: input.organisationId,
    status: 'not_connected',
    adAccountName: null,
    adAccountId: null,
    pageName: null,
    connectedAt: null,
    connectedBy: null,
  };
  return {
    ...state,
    metaConnections: state.metaConnections.map((c) =>
      c.organisationId === input.organisationId ? disconnected : c,
    ),
  };
}

export async function disconnectMeta(input: { organisationId: string }): Promise<void> {
  commit((state) => applyDisconnectMeta(state, input));
}

// ── Reads ───────────────────────────────────────────────────────────────────────────────────

/** An ad account Meta offers in the (simulated) consent step, with the Page its ads run from. */
export type MetaAdAccount = Pick<
  Extract<MetaConnection, { status: 'connected' }>,
  'adAccountName' | 'adAccountId' | 'pageName'
>;

/**
 * The ad accounts the client can pick in the simulated consent step: the organisation's one fake
 * account. Client members only, like `connectMeta`.
 */
export async function listMetaAdAccounts(organisationId: string): Promise<MetaAdAccount[]> {
  const state = readState();
  requireClientMember(state, organisationId);
  const account = fakeAdAccounts[organisationId];
  return account ? [copy(account)] : [];
}

export async function getMetaConnection(organisationId: string): Promise<MetaConnection> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(metaConnectionOf(state, organisationId));
}
