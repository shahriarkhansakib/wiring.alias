import type { DemoState, KnowledgeFact } from '@alias/contracts';
import type { KnowledgeContent } from '@/mocks/scripted-outputs';
import { requireOrganisationAccess } from './access';
import { copy, nextId } from './records';
import { readState } from './store';

/**
 * What Alias knows about each client's business. Facts are added by the steps that teach them
 * (the intake, the approved brief, the campaign results); editing them is Later.
 */

/** Adds facts to an organisation, stamped with the current demo time. */
export function addKnowledgeFacts(
  state: DemoState,
  organisationId: string,
  contents: readonly KnowledgeContent[],
): DemoState {
  const facts = [...state.knowledgeFacts];
  for (const content of contents) {
    facts.push({
      id: nextId('knowledge-fact', facts),
      organisationId,
      ...content,
      learnedAt: state.clock,
    });
  }
  return { ...state, knowledgeFacts: facts };
}

/** The organisation's knowledge facts, oldest first. */
export async function listKnowledgeFacts(organisationId: string): Promise<KnowledgeFact[]> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(state.knowledgeFacts.filter((fact) => fact.organisationId === organisationId));
}
