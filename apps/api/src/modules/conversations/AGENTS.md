# AGENTS.md — modules/conversations

Chat threads, messages, and per-staff read tracking across website, Instagram, Messenger, and
WhatsApp channels. Read `apps/api/AGENTS.md` first.

## What it does

Manages per-organisation conversations (`conversations` table, at most one per
`(organisation_id, channel)`), append-only conversation messages (`messages`), and per-staff unread
receipts (`conversation_reads`). Handles starting conversations with a scripted greeting, sending
client or staff messages (with canned AI auto-replies while `ai_handling`), staff take-over and
hand-back transitions, paginated inbox listing with unread counts, and marking threads read.

## How it works

**Wiring.** `index.ts` exports `createConversationsInfrastructure(db)`,
`createConversationsUseCases(deps)`, and `createConversationsRouter(deps)`. The composition root
(`src/composition/container.ts`) builds the repositories and use cases; `src/app.ts` mounts the
router.

**Authorization.** Organisation-scoped routes call
`authorizationEngine.authorizeOrganisation(actor, organisationId, permission, tx?)` with
`'organisation:conversations:read'` or `'organisation:conversations:write'` and pass the resulting
branded `OrganisationScope` to repository ports. Non-members and unassigned users receive
`404 NOT_FOUND`. Cross-organisation inbox listing (`GET /api/v1/conversations`) is restricted to
`platform_staff`.

**Handler state and handoff.** Only `ai_handling` and `staff_handling` are persisted in
PostgreSQL (`waiting_for_staff` is excluded from the DB `CHECK` constraint by design). Every state
transition enforces optimistic `expectedState` checks inside a transaction:

- `takeOverConversation` (`ai_handling` → `staff_handling`) sets `handlerUserId` to the calling
  staff user and appends a `system` message.
- `handBackConversation` (`staff_handling` → `ai_handling`) allows any `platform_staff` user to
  clear `handlerUserId` (`null`) and append a `system` message.
- While in `staff_handling`, only `handlerUserId` may send `author: 'staff'` messages.
- While in `ai_handling`, client messages append a deterministic canned reply from
  `domain/ai-reply.ts` (`CANNED_AI_REPLY_TEXT`).

**Audit.** `conversations.started`, `conversations.message_sent`, `conversations.taken_over`,
`conversations.handed_back`, and `conversations.read_marked` (plus rejected attempts via
`runWithRejectionAudit`) are appended to `audit_logs` inside the mutation transaction.

**Tables** (`infrastructure/schema.ts`):

| Table | Holds |
| --- | --- |
| `conversations` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`, indexed), `channel` (`website`, `whatsapp`, `messenger`, `instagram`; unique with `organisation_id`), `state` (`ai_handling`, `staff_handling`), `handler_user_id` (FK → `user.id`, synced with `staff_handling`), `last_message_at`, `created_at`, `updated_at`. |
| `conversation_reads` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`), `conversation_id` (FK → `conversations.id`, `on delete restrict`), `staff_user_id` (FK → `user.id`, unique with `conversation_id`), `last_read_at`, `created_at`, `updated_at`. |
| `messages` | `id`, `organisation_id` (FK → `organisations.id`, `on delete restrict`), `conversation_id` (FK → `conversations.id`, `on delete restrict`), `author` (`client`, `ai`, `staff`, `system`), `staff_user_id` (required iff `author = 'staff'`), non-blank `text`, `quick_replies` (`jsonb`), `sent_at`. |

**Endpoints** (`http/routes.ts`):

| Route | Guard | Purpose |
| --- | --- | --- |
| `GET /api/v1/conversations` | `requireAuth`, `platform_staff` | Paginated inbox list across accessible organisations (`200`). `waitingForStaff=true`: only chats staff have taken over and where the client wrote last, ignoring `system` notices. |
| `POST /api/v1/organisations/{id}/conversations` | `requireAuth`, `authorizeOrganisation` | Start one conversation per `(organisation, channel)` with greeting (`201`, `409` if duplicate). |
| `GET /api/v1/organisations/{id}/conversations` | `requireAuth`, `authorizeOrganisation` | List conversations for an organisation (`200`). |
| `GET /api/v1/organisations/{id}/conversations/{conversationId}` | `requireAuth`, `authorizeOrganisation` | Get conversation and message thread (`200`). |
| `GET /api/v1/organisations/{id}/conversations/{conversationId}/messages` | `requireAuth`, `authorizeOrganisation` | Cursor-paginated messages for a conversation (`200`). |
| `POST /api/v1/organisations/{id}/conversations/{conversationId}/messages` | `requireAuth`, `authorizeOrganisation` | Send client/staff message and deterministic AI reply (`201`). |
| `POST /api/v1/organisations/{id}/conversations/{conversationId}/take-over` | `requireAuth`, `authorizeOrganisation` (`platform_staff`) | Take over from AI (`200`). |
| `POST /api/v1/organisations/{id}/conversations/{conversationId}/hand-back` | `requireAuth`, `authorizeOrganisation` (`platform_staff`) | Hand back to AI (`200`). |
| `POST /api/v1/organisations/{id}/conversations/{conversationId}/read` | `requireAuth`, `authorizeOrganisation` (`platform_staff`) | Upsert staff read receipt (`200`). |

## Why

- Enforcing `UNIQUE (organisation_id, channel)` in PostgreSQL keeps one canonical thread per
  channel across campaigns without race-condition duplicates.
- Database `CHECK` constraints guarantee handler and author consistency (`staff_user_id` presence)
  at the persistence layer even under concurrent writes.
- Requiring `OrganisationScope` on every repository method prevents cross-tenant data access at
  compile time.
