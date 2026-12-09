import type { DemoState, KnowledgeFact } from '@alias/contracts';
import type { KnowledgeContent } from '@/mocks/scripted-outputs';
import { requireClientMember, requireOrganisationAccess } from './access';
import { DemoError } from './errors';
import { copy, findById, nextId, replaceById, tick } from './records';
import { commit, readState } from './store';

/**
 * What Alias knows about each client's business. Facts are added by the steps that teach them
 * (the intake, the approved brief, the campaign results) and can be added, edited, or deleted by
 * client members from `/app/history`.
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

export function applyAddClientKnowledgeFact(
  state: DemoState,
  input: { organisationId: string; statement: string },
): DemoState {
  requireClientMember(state, input.organisationId);
  const statement = input.statement.trim();
  if (statement.length === 0) {
    throw new DemoError('invalid_input', 'Write a fact before saving.');
  }
  const { state: ticked, now } = tick(state);
  const fact: KnowledgeFact = {
    id: nextId('knowledge-fact', ticked.knowledgeFacts),
    organisationId: input.organisationId,
    statement,
    source: 'chat',
    learnedAt: now,
  };
  return { ...ticked, knowledgeFacts: [...ticked.knowledgeFacts, fact] };
}

export function applyUpdateKnowledgeFact(
  state: DemoState,
  input: { factId: string; statement: string },
): DemoState {
  const fact = findById(state.knowledgeFacts, input.factId, 'knowledge fact');
  requireClientMember(state, fact.organisationId);
  const statement = input.statement.trim();
  if (statement.length === 0) {
    throw new DemoError('invalid_input', 'Write a fact before saving.');
  }
  return {
    ...state,
    knowledgeFacts: replaceById(state.knowledgeFacts, { ...fact, statement }),
  };
}

export function applyDeleteKnowledgeFact(state: DemoState, input: { factId: string }): DemoState {
  const fact = findById(state.knowledgeFacts, input.factId, 'knowledge fact');
  requireClientMember(state, fact.organisationId);
  return {
    ...state,
    knowledgeFacts: state.knowledgeFacts.filter((candidate) => candidate.id !== fact.id),
  };
}

export async function addClientKnowledgeFact(input: {
  organisationId: string;
  statement: string;
}): Promise<void> {
  commit((state) => applyAddClientKnowledgeFact(state, input));
}

export async function updateKnowledgeFact(input: {
  factId: string;
  statement: string;
}): Promise<void> {
  commit((state) => applyUpdateKnowledgeFact(state, input));
}

export async function deleteKnowledgeFact(input: { factId: string }): Promise<void> {
  commit((state) => applyDeleteKnowledgeFact(state, input));
}

/** The organisation's knowledge facts, oldest first. */
export async function listKnowledgeFacts(organisationId: string): Promise<KnowledgeFact[]> {
  const state = readState();
  requireOrganisationAccess(state, organisationId);
  return copy(state.knowledgeFacts.filter((fact) => fact.organisationId === organisationId));
}
