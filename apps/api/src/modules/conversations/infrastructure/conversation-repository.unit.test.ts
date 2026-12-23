import { describe, expect, it } from 'vitest';
import type {
  ConversationReadRepositoryPort,
  ConversationRepositoryPort,
  MessageRepositoryPort,
} from '../domain/ports.js';

describe('conversations repository compile-time OrganisationScope enforcement', () => {
  it('rejects calling organisation-scoped methods without a branded OrganisationScope', () => {
    const conversationRepo = {} as ConversationRepositoryPort;
    const readRepo = {} as ConversationReadRepositoryPort;
    const messageRepo = {} as MessageRepositoryPort;

    const fakeScope = {
      organisationId: '01950000-0000-7000-8000-000000000001',
      actorUserId: '01950000-0000-7000-8000-000000000002',
      accessRole: 'owner' as const,
      permission: 'organisation:conversations:read' as const,
    };

    const verifyCompileTimeChecks = () => {
      // @ts-expect-error plain string id must not satisfy OrganisationScope
      void conversationRepo.findById('01950000-0000-7000-8000-000000000001', 'conv-1');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void conversationRepo.create(fakeScope, {
        channel: 'website',
        state: 'ai_handling',
        handlerUserId: null,
      });
      // @ts-expect-error missing OrganisationScope
      void readRepo.upsert('01950000-0000-7000-8000-000000000001', {
        conversationId: 'conv-1',
        staffUserId: 'staff-1',
      });
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void readRepo.findByConversationAndStaff(fakeScope, 'conv-1', 'staff-1');
      // @ts-expect-error plain string id must not satisfy OrganisationScope
      void messageRepo.listByConversation('01950000-0000-7000-8000-000000000001', 'conv-1');
      // @ts-expect-error forged object without unique symbol brand must not satisfy OrganisationScope
      void messageRepo.append(fakeScope, {
        conversationId: 'conv-1',
        author: 'client',
        text: 'Hello',
      });
    };

    expect(typeof verifyCompileTimeChecks).toBe('function');
  });
});
