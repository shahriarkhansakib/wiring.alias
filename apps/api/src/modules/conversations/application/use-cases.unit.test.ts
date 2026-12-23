import { describe, expect, it, vi } from 'vitest';
import type { AuditLogPort } from '../../../shared/audit.js';
import {
  ConflictError,
  ForbiddenError,
  NotFoundError,
  ValidationError,
} from '../../../shared/errors.js';
import type { TransactionContext, UnitOfWork } from '../../../shared/unit-of-work.js';
import type { AuthenticatedIdentity } from '../../authn/index.js';
import type { AuthorizationEnginePort, OrganisationScope } from '../../authz/index.js';
import { CANNED_AI_REPLY_TEXT } from '../domain/ai-reply.js';
import type {
  ConversationReadRepositoryPort,
  ConversationRepositoryPort,
  MessageRepositoryPort,
} from '../domain/ports.js';
import type { ConversationReadRecord, ConversationRecord, MessageRecord } from '../domain/types.js';
import { createConversationsUseCases } from './use-cases.js';

const ORG_ID = '01955e6a-0000-7000-8000-000000000010';
const CONV_ID = '01955e6a-0000-7000-8000-000000000020';
const CLIENT_ID = '01955e6a-0000-7000-8000-000000000030';
const STAFF_A_ID = '01955e6a-0000-7000-8000-000000000040';
const STAFF_B_ID = '01955e6a-0000-7000-8000-000000000050';
const NOW = new Date('2026-12-20T10:00:00.000Z');
const LATER = new Date('2026-12-20T10:05:00.000Z');

const clientActor: AuthenticatedIdentity = {
  userId: CLIENT_ID,
  sessionId: '01955e6a-0000-7000-8000-000000000091',
  email: 'client@example.com',
  name: 'Client Owner',
  emailVerified: true,
  mfaEnabled: false,
};

const staffActorA: AuthenticatedIdentity = {
  userId: STAFF_A_ID,
  sessionId: '01955e6a-0000-7000-8000-000000000092',
  email: 'nusrat@example.com',
  name: 'Nusrat Jahan',
  emailVerified: true,
  mfaEnabled: true,
};

const staffActorB: AuthenticatedIdentity = {
  userId: STAFF_B_ID,
  sessionId: '01955e6a-0000-7000-8000-000000000093',
  email: 'tanvir@example.com',
  name: 'Tanvir Ahmed',
  emailVerified: true,
  mfaEnabled: true,
};

function makeScope(
  actorUserId: string,
  accessRole: 'owner' | 'member' | 'platform_staff',
): OrganisationScope {
  return {
    organisationId: ORG_ID,
    actorUserId,
    accessRole,
    permission: 'organisation:conversations:write',
  } as unknown as OrganisationScope;
}

function makeConversation(overrides: Partial<ConversationRecord> = {}): ConversationRecord {
  return {
    id: CONV_ID,
    organisationId: ORG_ID,
    channel: 'website',
    state: 'ai_handling',
    handlerUserId: null,
    lastMessageAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
    ...overrides,
  };
}

function makeMessage(overrides: Partial<MessageRecord> = {}): MessageRecord {
  return {
    id: '01955e6a-0000-7000-8000-000000000101',
    organisationId: ORG_ID,
    conversationId: CONV_ID,
    author: 'client',
    staffUserId: null,
    text: 'Hello Alias',
    quickReplies: [],
    sentAt: NOW,
    ...overrides,
  };
}

function makeRead(overrides: Partial<ConversationReadRecord> = {}): ConversationReadRecord {
  return {
    id: '01955e6a-0000-7000-8000-000000000201',
    organisationId: ORG_ID,
    conversationId: CONV_ID,
    staffUserId: STAFF_A_ID,
    lastReadAt: LATER,
    createdAt: LATER,
    updatedAt: LATER,
    ...overrides,
  };
}

function createHarness(
  options: {
    accessRole?: 'owner' | 'member' | 'platform_staff';
    principalType?: 'admin' | 'user';
    conversation?: ConversationRecord | null;
  } = {},
) {
  const fakeTx = {} as TransactionContext;
  const unitOfWork: UnitOfWork = {
    async runInTransaction(fn) {
      return fn(fakeTx);
    },
    async runWithAdvisoryLock(_key, fn) {
      return fn(fakeTx);
    },
  };

  const role = options.accessRole ?? 'owner';
  const authorizationEngine = {
    authorizeOrganisation: vi.fn(async (actor: AuthenticatedIdentity) =>
      makeScope(actor.userId, role),
    ),
    resolveAccessContext: vi.fn(async (actor: AuthenticatedIdentity) => ({
      principalType: options.principalType ?? (role === 'platform_staff' ? 'admin' : 'user'),
      platformRoleKey: role === 'platform_staff' ? 'platform_admin' : null,
      requirePlatformMfa: true,
      mfaRequired: false,
      user: actor,
    })),
    findAccessibleOrganisationIds: vi.fn().mockResolvedValue([ORG_ID]),
  } as unknown as AuthorizationEnginePort;

  const conversation =
    options.conversation === undefined ? makeConversation() : options.conversation;

  const conversationRepository: ConversationRepositoryPort = {
    create: vi.fn().mockResolvedValue(makeConversation()),
    findById: vi.fn().mockResolvedValue(conversation),
    findByIdForUpdate: vi.fn().mockResolvedValue(conversation),
    findByChannel: vi.fn().mockResolvedValue(null),
    listByOrganisation: vi.fn().mockResolvedValue(conversation ? [conversation] : []),
    listByOrganisationIds: vi.fn().mockResolvedValue({
      items: conversation ? [conversation] : [],
      total: conversation ? 1 : 0,
    }),
    updateHandlerState: vi
      .fn()
      .mockResolvedValue(makeConversation({ state: 'staff_handling', handlerUserId: STAFF_A_ID })),
  };

  const conversationReadRepository: ConversationReadRepositoryPort = {
    upsert: vi.fn().mockResolvedValue(makeRead()),
    findByConversationAndStaff: vi.fn().mockResolvedValue(null),
    listByOrganisationAndStaff: vi.fn().mockResolvedValue([]),
    listForStaffInOrganisations: vi.fn().mockResolvedValue([]),
  };

  const messageRepository: MessageRepositoryPort = {
    append: vi.fn().mockResolvedValue(makeMessage()),
    appendMany: vi.fn().mockResolvedValue([
      makeMessage(),
      makeMessage({
        id: '01955e6a-0000-7000-8000-000000000102',
        author: 'ai',
        text: CANNED_AI_REPLY_TEXT,
        sentAt: new Date(NOW.getTime() + 1),
      }),
    ]),
    listByConversation: vi.fn().mockResolvedValue([makeMessage()]),
    findLatestByConversation: vi.fn().mockResolvedValue(makeMessage()),
    listLatestForOrganisations: vi.fn().mockResolvedValue([makeMessage()]),
    listLatestByAuthorForOrganisations: vi.fn().mockResolvedValue([makeMessage()]),
  };

  const auditLog: AuditLogPort = {
    append: vi.fn().mockResolvedValue(undefined),
  };

  const useCases = createConversationsUseCases({
    unitOfWork,
    authorizationEngine,
    conversationRepository,
    conversationReadRepository,
    messageRepository,
    auditLog,
    findOrganisationByScope: vi.fn().mockResolvedValue({ name: 'Kanchan Bake House' }),
  });

  return {
    useCases,
    authorizationEngine,
    conversationRepository,
    conversationReadRepository,
    messageRepository,
    auditLog,
    fakeTx,
  };
}

describe('conversations use cases', () => {
  describe('happy paths', () => {
    it('starts a client conversation with greeting message and audit row', async () => {
      const { useCases, conversationRepository, messageRepository, auditLog, fakeTx } =
        createHarness();

      const result = await useCases.startClientConversation({
        actor: clientActor,
        organisationId: ORG_ID,
        channel: 'website',
        requestId: 'req-1',
      });

      expect(conversationRepository.create).toHaveBeenCalled();
      expect(messageRepository.append).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          author: 'ai',
          staffUserId: null,
          text: expect.stringContaining('Kanchan Bake House'),
        }),
        fakeTx,
      );
      expect(auditLog.append).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'conversations.started', outcome: 'success' }),
        fakeTx,
      );
      expect(result.messages).toHaveLength(1);
    });

    it('appends client message and deterministic server AI reply in ai_handling', async () => {
      const { useCases, messageRepository, auditLog, fakeTx } = createHarness({
        accessRole: 'owner',
        conversation: makeConversation({ state: 'ai_handling', handlerUserId: null }),
      });

      const res = await useCases.sendMessage({
        actor: clientActor,
        organisationId: ORG_ID,
        conversationId: CONV_ID,
        text: '  Promote winter cakes  ',
        requestId: 'req-2',
      });

      expect(messageRepository.appendMany).toHaveBeenCalledWith(
        expect.anything(),
        CONV_ID,
        [
          expect.objectContaining({
            author: 'client',
            staffUserId: null,
            text: 'Promote winter cakes',
          }),
          expect.objectContaining({ author: 'ai', staffUserId: null, text: CANNED_AI_REPLY_TEXT }),
        ],
        fakeTx,
      );
      expect(res.message.author).toBe('client');
      expect(res.aiReply?.text).toBe(CANNED_AI_REPLY_TEXT);
      expect(auditLog.append).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'conversations.message_sent', outcome: 'success' }),
        fakeTx,
      );
    });

    it('skips AI reply when client writes during staff_handling', async () => {
      const { useCases, messageRepository } = createHarness({
        accessRole: 'owner',
        conversation: makeConversation({ state: 'staff_handling', handlerUserId: STAFF_A_ID }),
      });

      const res = await useCases.sendMessage({
        actor: clientActor,
        organisationId: ORG_ID,
        conversationId: CONV_ID,
        text: 'Following up',
        requestId: 'req-3',
      });

      expect(messageRepository.append).toHaveBeenCalledTimes(1);
      expect(messageRepository.appendMany).not.toHaveBeenCalled();
      expect(res.aiReply).toBeNull();
    });

    it('allows staff takeover, any staff hand-back, and per-staff markConversationRead', async () => {
      const h1 = createHarness({
        accessRole: 'platform_staff',
        conversation: makeConversation({ state: 'ai_handling', handlerUserId: null }),
      });
      await h1.useCases.takeOverConversation({
        actor: staffActorA,
        organisationId: ORG_ID,
        conversationId: CONV_ID,
        requestId: 'req-takeover',
      });
      expect(h1.conversationRepository.updateHandlerState).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          state: 'staff_handling',
          handlerUserId: STAFF_A_ID,
          expectedState: 'ai_handling',
        }),
        h1.fakeTx,
      );

      // Different staff member (Staff B) can hand back a conversation held by Staff A
      const h2 = createHarness({
        accessRole: 'platform_staff',
        conversation: makeConversation({ state: 'staff_handling', handlerUserId: STAFF_A_ID }),
      });
      vi.mocked(h2.conversationRepository.updateHandlerState).mockResolvedValue(
        makeConversation({ state: 'ai_handling', handlerUserId: null }),
      );
      await h2.useCases.handBackConversation({
        actor: staffActorB,
        organisationId: ORG_ID,
        conversationId: CONV_ID,
        requestId: 'req-handback',
      });
      expect(h2.conversationRepository.updateHandlerState).toHaveBeenCalledWith(
        expect.anything(),
        expect.objectContaining({
          state: 'ai_handling',
          handlerUserId: null,
          expectedState: 'staff_handling',
        }),
        h2.fakeTx,
      );

      await h2.useCases.markConversationRead({
        actor: staffActorB,
        organisationId: ORG_ID,
        conversationId: CONV_ID,
        requestId: 'req-read',
      });
      expect(h2.conversationReadRepository.upsert).toHaveBeenCalledWith(
        expect.anything(),
        { conversationId: CONV_ID, staffUserId: STAFF_B_ID },
        h2.fakeTx,
      );
    });

    it('computes unread strictly against client messages for the calling staff member', async () => {
      const h = createHarness({
        accessRole: 'platform_staff',
        conversation: makeConversation(),
      });
      vi.mocked(h.messageRepository.listLatestForOrganisations).mockResolvedValue([
        makeMessage({ author: 'ai', sentAt: LATER }),
      ]);
      vi.mocked(h.messageRepository.listLatestByAuthorForOrganisations).mockResolvedValue([
        makeMessage({ author: 'client', sentAt: NOW }),
      ]);
      vi.mocked(h.conversationReadRepository.listForStaffInOrganisations).mockResolvedValue([]);

      const unreadList = await h.useCases.listInboxConversations({
        actor: staffActorA,
        page: 1,
        limit: 20,
      });
      expect(unreadList.items[0]?.unread).toBe(true);

      vi.mocked(h.conversationReadRepository.listForStaffInOrganisations).mockResolvedValue([
        makeRead({ staffUserId: STAFF_A_ID, lastReadAt: LATER }),
      ]);
      const readList = await h.useCases.listInboxConversations({
        actor: staffActorA,
        unreadOnly: true,
        page: 1,
        limit: 20,
      });
      expect(readList.items).toEqual([]);
      expect(readList.pagination.total).toBe(0);
    });
  });

  describe('error cases', () => {
    it('throws ConflictError on duplicate channel conversation', async () => {
      const h = createHarness();
      vi.mocked(h.conversationRepository.findByChannel).mockResolvedValue(makeConversation());

      await expect(
        h.useCases.startClientConversation({
          actor: clientActor,
          organisationId: ORG_ID,
          channel: 'website',
          requestId: 'req-dup',
        }),
      ).rejects.toBeInstanceOf(ConflictError);
      expect(h.auditLog.append).toHaveBeenCalledWith(
        expect.objectContaining({ action: 'conversations.start.rejected', outcome: 'rejected' }),
      );
    });

    it('rejects invalid text, invalid author/staff pairs, and missing conversations', async () => {
      const h = createHarness({ conversation: null });

      await expect(
        h.useCases.sendMessage({
          actor: clientActor,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          text: '   ',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        h.useCases.sendMessage({
          actor: staffActorA,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          text: 'Hi',
          author: 'staff',
          staffUserId: null,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        h.useCases.sendMessage({
          actor: clientActor,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          text: 'Hi',
          author: 'client',
          staffUserId: STAFF_A_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ValidationError);

      await expect(
        h.useCases.sendMessage({
          actor: clientActor,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          text: 'Hi',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(NotFoundError);
    });

    it('forbids clients from takeOver, handBack, markRead, staff inbox, and staff spoofing', async () => {
      const h = createHarness({ accessRole: 'owner', principalType: 'user' });

      await expect(
        h.useCases.takeOverConversation({
          actor: clientActor,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        h.useCases.handBackConversation({
          actor: clientActor,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        h.useCases.markConversationRead({
          actor: clientActor,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        h.useCases.listInboxConversations({ actor: clientActor, page: 1, limit: 20 }),
      ).rejects.toBeInstanceOf(ForbiddenError);

      await expect(
        h.useCases.sendMessage({
          actor: clientActor,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          text: 'Spoof',
          author: 'staff',
          staffUserId: STAFF_A_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ForbiddenError);
    });

    it('rejects staff reply when not current handler and invalid takeover/handback transitions', async () => {
      const aiConvHarness = createHarness({
        accessRole: 'platform_staff',
        conversation: makeConversation({ state: 'ai_handling', handlerUserId: null }),
      });

      await expect(
        aiConvHarness.useCases.sendMessage({
          actor: staffActorA,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          text: 'Not handling yet',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        aiConvHarness.useCases.handBackConversation({
          actor: staffActorA,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      const otherStaffHarness = createHarness({
        accessRole: 'platform_staff',
        conversation: makeConversation({ state: 'staff_handling', handlerUserId: STAFF_A_ID }),
      });

      await expect(
        otherStaffHarness.useCases.sendMessage({
          actor: staffActorB,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          text: 'Wrong handler',
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);

      await expect(
        otherStaffHarness.useCases.takeOverConversation({
          actor: staffActorB,
          organisationId: ORG_ID,
          conversationId: CONV_ID,
          requestId: null,
        }),
      ).rejects.toBeInstanceOf(ConflictError);
    });
  });
});
