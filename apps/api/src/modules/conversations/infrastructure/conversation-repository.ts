import type { ConversationChannel, MessageAuthor } from '@alias/contracts';
import { and, count, desc, eq, inArray, lt, or, sql } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { resolveExecutor } from '../../../db/executor.js';
import { NotFoundError } from '../../../shared/errors.js';
import { generateId } from '../../../shared/id.js';
import type { TransactionContext } from '../../../shared/unit-of-work.js';
import type { OrganisationScope } from '../../authz/index.js';
import type {
  ConversationReadRepositoryPort,
  ConversationRepositoryPort,
  MessageRepositoryPort,
} from '../domain/ports.js';
import type {
  ConversationReadRecord,
  ConversationRecord,
  CreateConversationRecordInput,
  CreateMessageRecordInput,
  ListInboxConversationsOptions,
  ListMessagesOptions,
  MessageRecord,
  PersistedConversationState,
  UpdateConversationHandlerStateInput,
  UpsertConversationReadInput,
} from '../domain/types.js';
import { conversationReads, conversations, messages } from './schema.js';

function mapConversationRow(row: typeof conversations.$inferSelect): ConversationRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    channel: row.channel as ConversationChannel,
    state: row.state as PersistedConversationState,
    handlerUserId: row.handlerUserId,
    lastMessageAt: row.lastMessageAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapConversationReadRow(
  row: typeof conversationReads.$inferSelect,
): ConversationReadRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    conversationId: row.conversationId,
    staffUserId: row.staffUserId,
    lastReadAt: row.lastReadAt,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function mapMessageRow(row: typeof messages.$inferSelect): MessageRecord {
  return {
    id: row.id,
    organisationId: row.organisationId,
    conversationId: row.conversationId,
    author: row.author as MessageAuthor,
    staffUserId: row.staffUserId,
    text: row.text,
    quickReplies: [...row.quickReplies],
    sentAt: row.sentAt,
  };
}

export function createDrizzleConversationRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): ConversationRepositoryPort {
  return {
    async create(
      scope: OrganisationScope,
      input: CreateConversationRecordInput,
      tx?: TransactionContext,
    ): Promise<ConversationRecord> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .insert(conversations)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          channel: input.channel,
          state: input.state,
          handlerUserId: input.handlerUserId,
          ...(input.lastMessageAt ? { lastMessageAt: input.lastMessageAt } : {}),
        })
        .returning();

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert conversation');
      }
      return mapConversationRow(row);
    },

    async findById(
      scope: OrganisationScope,
      conversationId: string,
      tx?: TransactionContext,
    ): Promise<ConversationRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.organisationId, scope.organisationId),
            eq(conversations.id, conversationId),
          ),
        )
        .limit(1);
      const row = rows[0];
      return row ? mapConversationRow(row) : null;
    },

    async findByIdForUpdate(
      scope: OrganisationScope,
      conversationId: string,
      tx: TransactionContext,
    ): Promise<ConversationRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.organisationId, scope.organisationId),
            eq(conversations.id, conversationId),
          ),
        )
        .for('update')
        .limit(1);
      const row = rows[0];
      return row ? mapConversationRow(row) : null;
    },

    async findByChannel(
      scope: OrganisationScope,
      channel: ConversationChannel,
      tx?: TransactionContext,
    ): Promise<ConversationRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(conversations)
        .where(
          and(
            eq(conversations.organisationId, scope.organisationId),
            eq(conversations.channel, channel),
          ),
        )
        .limit(1);
      const row = rows[0];
      return row ? mapConversationRow(row) : null;
    },

    async listByOrganisation(
      scope: OrganisationScope,
      tx?: TransactionContext,
    ): Promise<ConversationRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(conversations)
        .where(eq(conversations.organisationId, scope.organisationId))
        .orderBy(desc(conversations.lastMessageAt), desc(conversations.id));
      return rows.map(mapConversationRow);
    },

    async listByOrganisationIds(
      organisationIds: readonly string[],
      options?: ListInboxConversationsOptions,
      tx?: TransactionContext,
    ): Promise<{ items: ConversationRecord[]; total: number }> {
      if (organisationIds.length === 0) {
        return { items: [], total: 0 };
      }

      const executor = resolveExecutor(db, tx);
      const conditions = [inArray(conversations.organisationId, [...organisationIds])];
      if (options?.channel) {
        conditions.push(eq(conversations.channel, options.channel));
      }
      if (options?.state) {
        conditions.push(eq(conversations.state, options.state));
      }
      if (options?.waitingForStaff) {
        // System notices ("… is answering") don't count as an answer to the client.
        conditions.push(
          eq(conversations.state, 'staff_handling'),
          sql`(
            SELECT m.author FROM ${messages} m
            WHERE m.conversation_id = ${conversations.id} AND m.author <> 'system'
            ORDER BY m.sent_at DESC, m.id DESC
            LIMIT 1
          ) = 'client'`,
        );
      }
      const whereClause = and(...conditions);

      const baseQuery = executor
        .select()
        .from(conversations)
        .where(whereClause)
        .orderBy(desc(conversations.lastMessageAt), desc(conversations.id));

      const [totalRows, rows] = await Promise.all([
        executor.select({ total: count() }).from(conversations).where(whereClause),
        options?.limit !== undefined
          ? baseQuery.limit(options.limit).offset(((options.page ?? 1) - 1) * options.limit)
          : baseQuery,
      ]);

      return {
        items: rows.map(mapConversationRow),
        total: Number(totalRows[0]?.total ?? 0),
      };
    },

    async updateHandlerState(
      scope: OrganisationScope,
      input: UpdateConversationHandlerStateInput,
      tx?: TransactionContext,
    ): Promise<ConversationRecord | null> {
      const executor = resolveExecutor(db, tx);
      const conditions = [
        eq(conversations.organisationId, scope.organisationId),
        eq(conversations.id, input.conversationId),
      ];
      if (input.expectedState) {
        conditions.push(eq(conversations.state, input.expectedState));
      }

      const rows = await executor
        .update(conversations)
        .set({
          state: input.state,
          handlerUserId: input.handlerUserId,
          updatedAt: new Date(),
        })
        .where(and(...conditions))
        .returning();

      const row = rows[0];
      return row ? mapConversationRow(row) : null;
    },
  };
}

export function createDrizzleConversationReadRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): ConversationReadRepositoryPort {
  return {
    async upsert(
      scope: OrganisationScope,
      input: UpsertConversationReadInput,
      tx?: TransactionContext,
    ): Promise<ConversationReadRecord> {
      const executor = resolveExecutor(db, tx);

      const parentRows = await executor
        .select({ id: conversations.id })
        .from(conversations)
        .where(
          and(
            eq(conversations.organisationId, scope.organisationId),
            eq(conversations.id, input.conversationId),
          ),
        )
        .limit(1);
      if (!parentRows[0]) {
        throw new NotFoundError('Conversation not found');
      }

      const now = new Date();
      const rows = await executor
        .insert(conversationReads)
        .values({
          id: generateId(),
          organisationId: scope.organisationId,
          conversationId: input.conversationId,
          staffUserId: input.staffUserId,
          lastReadAt: input.lastReadAt ?? now,
        })
        .onConflictDoUpdate({
          target: [conversationReads.conversationId, conversationReads.staffUserId],
          set: {
            lastReadAt: sql`GREATEST(${conversationReads.lastReadAt}, EXCLUDED.last_read_at)`,
            updatedAt: now,
          },
        })
        .returning();

      const row = rows[0];
      if (!row) {
        throw new Error('Failed to upsert conversation read');
      }
      return mapConversationReadRow(row);
    },

    async findByConversationAndStaff(
      scope: OrganisationScope,
      conversationId: string,
      staffUserId: string,
      tx?: TransactionContext,
    ): Promise<ConversationReadRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(conversationReads)
        .where(
          and(
            eq(conversationReads.organisationId, scope.organisationId),
            eq(conversationReads.conversationId, conversationId),
            eq(conversationReads.staffUserId, staffUserId),
          ),
        )
        .limit(1);
      const row = rows[0];
      return row ? mapConversationReadRow(row) : null;
    },

    async listByOrganisationAndStaff(
      scope: OrganisationScope,
      staffUserId: string,
      tx?: TransactionContext,
    ): Promise<ConversationReadRecord[]> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(conversationReads)
        .where(
          and(
            eq(conversationReads.organisationId, scope.organisationId),
            eq(conversationReads.staffUserId, staffUserId),
          ),
        );
      return rows.map(mapConversationReadRow);
    },

    async listForStaffInOrganisations(
      staffUserId: string,
      organisationIds: readonly string[],
      tx?: TransactionContext,
    ): Promise<ConversationReadRecord[]> {
      if (organisationIds.length === 0) {
        return [];
      }
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(conversationReads)
        .where(
          and(
            eq(conversationReads.staffUserId, staffUserId),
            inArray(conversationReads.organisationId, [...organisationIds]),
          ),
        );
      return rows.map(mapConversationReadRow);
    },
  };
}

export function createDrizzleMessageRepository(
  db: NodePgDatabase<Record<string, unknown>>,
): MessageRepositoryPort {
  async function appendBatchSerialized(
    scope: OrganisationScope,
    conversationId: string,
    items: readonly Omit<CreateMessageRecordInput, 'conversationId'>[],
    tx?: TransactionContext,
  ): Promise<MessageRecord[]> {
    const executor = resolveExecutor(db, tx);

    // Serialize message inserts and `last_message_at` updates against concurrent writers in the
    // same conversation by locking the parent row `FOR UPDATE`.
    const parentRows = await executor
      .select({ id: conversations.id })
      .from(conversations)
      .where(
        and(
          eq(conversations.organisationId, scope.organisationId),
          eq(conversations.id, conversationId),
        ),
      )
      .for('update');
    if (!parentRows[0]) {
      throw new NotFoundError('Conversation not found');
    }

    if (items.length === 0) {
      return [];
    }

    const insertedRows = await executor
      .insert(messages)
      .values(
        items.map((item) => ({
          id: generateId(),
          organisationId: scope.organisationId,
          conversationId,
          author: item.author,
          staffUserId: item.staffUserId ?? null,
          text: item.text,
          quickReplies: item.quickReplies ? [...item.quickReplies] : [],
          ...(item.sentAt ? { sentAt: item.sentAt } : {}),
        })),
      )
      .returning();

    let latestSentAt = insertedRows[0]?.sentAt;
    for (const row of insertedRows) {
      if (!latestSentAt || row.sentAt > latestSentAt) {
        latestSentAt = row.sentAt;
      }
    }

    if (latestSentAt) {
      await executor
        .update(conversations)
        .set({
          lastMessageAt: sql`GREATEST(${conversations.lastMessageAt}, ${latestSentAt})`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(conversations.organisationId, scope.organisationId),
            eq(conversations.id, conversationId),
          ),
        );
    }

    return insertedRows.map(mapMessageRow);
  }

  return {
    async append(
      scope: OrganisationScope,
      input: CreateMessageRecordInput,
      tx?: TransactionContext,
    ): Promise<MessageRecord> {
      const rows = await appendBatchSerialized(scope, input.conversationId, [input], tx);
      const row = rows[0];
      if (!row) {
        throw new Error('Failed to insert message');
      }
      return row;
    },

    async appendMany(
      scope: OrganisationScope,
      conversationId: string,
      items: readonly Omit<CreateMessageRecordInput, 'conversationId'>[],
      tx?: TransactionContext,
    ): Promise<MessageRecord[]> {
      return appendBatchSerialized(scope, conversationId, items, tx);
    },

    async listByConversation(
      scope: OrganisationScope,
      conversationId: string,
      options?: ListMessagesOptions,
      tx?: TransactionContext,
    ): Promise<MessageRecord[]> {
      const executor = resolveExecutor(db, tx);
      const conditions = [
        eq(messages.organisationId, scope.organisationId),
        eq(messages.conversationId, conversationId),
      ];

      if (options?.before) {
        const { sentAt, id } = options.before;
        const cursorFilter = or(
          lt(messages.sentAt, sentAt),
          and(eq(messages.sentAt, sentAt), lt(messages.id, id)),
        );
        if (cursorFilter) {
          conditions.push(cursorFilter);
        }
      }

      if (options?.limit !== undefined) {
        const rows = await executor
          .select()
          .from(messages)
          .where(and(...conditions))
          .orderBy(desc(messages.sentAt), desc(messages.id))
          .limit(options.limit);
        return rows.reverse().map(mapMessageRow);
      }

      const rows = await executor
        .select()
        .from(messages)
        .where(and(...conditions))
        .orderBy(messages.sentAt, messages.id);
      return rows.map(mapMessageRow);
    },

    async findLatestByConversation(
      scope: OrganisationScope,
      conversationId: string,
      tx?: TransactionContext,
    ): Promise<MessageRecord | null> {
      const executor = resolveExecutor(db, tx);
      const rows = await executor
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.organisationId, scope.organisationId),
            eq(messages.conversationId, conversationId),
          ),
        )
        .orderBy(desc(messages.sentAt), desc(messages.id))
        .limit(1);
      const row = rows[0];
      return row ? mapMessageRow(row) : null;
    },

    async listLatestForOrganisations(
      organisationIds: readonly string[],
      conversationIds: readonly string[],
      tx?: TransactionContext,
    ): Promise<MessageRecord[]> {
      return listLatestDistinctForOrganisations(organisationIds, conversationIds, undefined, tx);
    },

    async listLatestByAuthorForOrganisations(
      organisationIds: readonly string[],
      conversationIds: readonly string[],
      author: MessageAuthor,
      tx?: TransactionContext,
    ): Promise<MessageRecord[]> {
      return listLatestDistinctForOrganisations(organisationIds, conversationIds, author, tx);
    },
  };

  async function listLatestDistinctForOrganisations(
    organisationIds: readonly string[],
    conversationIds: readonly string[],
    author?: MessageAuthor,
    tx?: TransactionContext,
  ): Promise<MessageRecord[]> {
    if (organisationIds.length === 0 || conversationIds.length === 0) {
      return [];
    }

    const executor = resolveExecutor(db, tx);
    const conditions = [
      inArray(messages.organisationId, [...organisationIds]),
      inArray(messages.conversationId, [...conversationIds]),
    ];
    if (author) {
      conditions.push(eq(messages.author, author));
    }

    const rows = await executor
      .selectDistinctOn([messages.conversationId])
      .from(messages)
      .where(and(...conditions))
      .orderBy(messages.conversationId, desc(messages.sentAt), desc(messages.id));
    return rows.map(mapMessageRow);
  }
}
