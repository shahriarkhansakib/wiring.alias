# AGENTS.md: apps/web/src/lib/data

The data-access layer for the not-yet-migrated B2–B5 business areas: the **only** code that
reads or changes demo data, and the only code that imports `src/mocks/` (`pnpm lint:arch` enforces
it). Real authentication, access context, and staff invites live in `apps/api` and `SessionProvider`.
Read the root `AGENTS.md` and `apps/web/AGENTS.md` first. The spec is
[`docs/screen-map.md`](../../../../../docs/screen-map.md); decisions are cited by number (D1–D14,
Q1–Q4).

## What it does

One `async` API that screens call to read the demo and move a run through the journey, with the
access and approval rules enforced here, not only in the UI.

| File | What it holds |
| --- | --- |
| `store.ts` | The one in-memory `DemoState`: the demo saved to `localStorage['alias-demo:v1']` (shared by every tab), the session to `sessionStorage['alias-demo:v1:session']` (per tab); `commit`, `subscribe`, and the listener for other tabs' saves. |
| `use-demo-query.ts` | `useDemoQuery(query, deps)`: the hook client components read through. |
| `errors.ts` | `DemoError` with a `code` naming the broken rule (`forbidden`, `invalid_transition`, …). |
| `access.ts` | Who may see what (D2): clients their organisations, operators their assigned clients, admins all. |
| `approval.ts` | The shared approval state machine for brief, plan and creative set. |
| `versions.ts` | Reading versioned outputs; leaves out versions a client may not see yet (Q1). |
| `records.ts` | Ids (`nextId`), the demo clock (`tick`), find and replace helpers. |
| `simulate-work.ts` | `simulateWork(kind)`: the one shared delay helper, and its off switch. |
| `session.ts` | `signIn`, `signOut`, `selectOrganisation`, `getSession`, `listDemoPersonas`. |
| `session-rules.ts` | Pure session rules shared with the store: `sessionFor`, `keepValidSession`. |
| `conversations.ts` | Legacy mock code used only by the demo-slug workspaces (`DemoAdminCampaignWorkspace`) and checkpoint fixtures until `#152` removes them (`startIntake`, `sendMessage`, `completeIntake`, `takeOverConversation`, `handBackConversation`, `markConversationRead`, `listInboxConversations`, `isConversationUnread`, `inboxSuggestionsOf`, `getIntakeStatus`, `getConversationStaff`). Real UI chat and Inbox use `client-chat-api.ts`, `public-intake.ts`, and `admin-inbox-api.ts`. |
| `progress.ts` | `getRunProgress(orgId)`: Home's Stepper step (D13) and its **one** next action, from the pure `progressOf(state, orgId)`, which `progress.test.ts` checks at every checkpoint. |
| `runs.ts` | `getRun`, `getCurrentRun(orgId)` (latest run, `null` when none), `listRuns`, `getRunLifecycle(orgId)` and `runLifecycleOf(state, orgId)` (structured 7-stage lifecycle for the latest run). |
| `briefs.ts` | Legacy mock code used only by the demo-slug workspaces (`DemoAdminCampaignWorkspace`, `ClientBrief` in `DemoClientCampaignWorkspace`, `LegacyDemoClientHistory`, `RecordAccess`), checkpoint fixtures, and tests until `#152` removes them (`approveBrief`, `requestBriefChanges`, `getBrief`, `getBriefVersions`, `getBriefById`, `getAnsweredChangeRequest`). Real brief review and client/admin brief steps use `briefs-api.ts`. |
| `plans.ts`, `creatives.ts` | `plans.ts` (`generatePlan`, `approvePlan`, `listPlannerQueue`) is legacy mock code kept only for `#152` (demo-slug `/admin/planner` sessions, `DemoAdminCampaignWorkspace`, `LegacyDemoClientHistory`, and legacy `/app/campaigns` demo slugs; real `/admin/planner`, `/admin/campaign` Budget step, `/app/campaigns/[id]` Budget step, `RealClientHistory`, and the `creatives` budget-plan gate all use `src/lib/plans-api.ts` and `apps/api/src/modules/plans`); `creatives.ts` is legacy mock code used by `/admin/studio` queue and demo-slug workspaces until `#152` removes them (`src/lib/creatives-api.ts` powers real creative sets). |
| `creative-board.ts` | Exports `BOARD_ASSET_PRESETS` and legacy `localStorage`-backed board functions for `DemoAdminCampaignWorkspace` (`?client=org-...`). Real API-backed board state in `/admin/campaign` uses `src/lib/creatives-api.ts` (`ApiCreativeBoard`). |
| `work-queue.ts` | `getStaffWork(options?)` and `getDashboardStats(options?)`: the admin dashboard's five work-queue counts and five agency overview stat cards (`totalClients`, `totalCampaigns`, `activeConversations`, `completedResearch`, `completedBriefs`) over the clients the staff member may see (`scope: 'all' | 'mine'`, where `'mine'` filters to `assignedStaffIds`), from the pure `staffWorkOf` and `dashboardStatsOf` helpers. | main
| `meta.ts` | `connectMeta`, `getMetaConnection`, `listMetaAdAccounts(orgId)` (the fake ad account and Page the simulated consent step offers; client members only). |
| `campaigns.ts` | `publishCampaign`, `recordResults`, campaign, metrics and insight reads (`getInsightSummary` for clients, D14); `listPublishingQueue()` (staff: current runs at `publishing` or `live` whose creatives the client approved, with the Meta connection and the campaign; a run leaves when its results are in); `skipToResults()` and `countCampaignsAwaitingResults()` for the demo toolbar (no persona needed, like `resetDemo`). |
| `organisations.ts`, `knowledge.ts` | `listClientsFor`, `getOrganisation`, `listStaff`; `knowledge.ts` (`addClientKnowledgeFact`, `updateKnowledgeFact`, `deleteKnowledgeFact`, `listKnowledgeFacts`) is now legacy mock code used only by seeded demo-slug `/app/history` checkpoints (`LegacyDemoClientHistory`) until `#152` removes them. Real Knowledge Facts UI uses `admin-facts-api.ts`. |
| `client-facts.ts` | Legacy mock code used only by checkpoint fixtures and unit tests until `#152` removes it (`getClientFacts`, `clientFactsOf`, `countClientFacts`, `inboxBriefOf`, `coreRequirementsOf`, `updateClientFact`, `applyUpdateClientFact`). Real Client Facts UI and pure helpers live in `admin-facts-api.ts` and `client-facts-helpers.ts`. |
| `checkpoints.ts` | `buildCheckpoint(id)`, `loadCheckpoint(id)`, `resetDemo(id = 'start')`. |
| `test-support.ts` | Test-only helpers (fresh in-memory storage, `startAt(checkpoint, email)`). Never import it in app code. |

## How it works

- **Pure transitions plus thin async actions.** Every action is two functions in the same file:
  `applyApproveBrief(state, input) → state` checks the rules and returns a new state (or throws a
  `DemoError`), with no storage and no delay; `approveBrief(input)` waits with `simulateWork` where
  the map shows "generating…", then `commit`s the transition. `commit` re-reads shared `localStorage`
  before applying the transition (so a concurrent write from another tab is not lost), validates
  the result with `DemoStateSchema`, saves it and notifies subscribers. An action that throws
  changes nothing.
- **Checkpoints replay the story.** `buildCheckpoint(id)` starts from `createStartState()` and
  applies the steps of `src/mocks/story-script.ts` up to the checkpoint's marker, through the same
  `apply…` functions the app runs (`applyStoryStep`). So checkpoints can't drift from the actions,
  and a test that loads every checkpoint exercises every action.
- **`resetDemo(id)`** (the demo toolbar) replaces the state with a checkpoint but keeps whoever is
  viewing the demo signed in, with their workspace if they may still see it. `loadCheckpoint(id)`
  (tests) keeps the session the replay ended with.
- **Deterministic.** No `Date.now()` and no random ids. Each transition moves `state.clock` on by
  one minute and stamps its records with it; `recordResults` moves it to the campaign's end (14
  days after publishing). New ids are `<prefix>-<n>` (see `src/mocks/AGENTS.md` for why they can't
  collide with fixture ids). Replaying the story twice gives byte-identical state.
- **Access (D2).** Every read and action resolves the session's persona first. A record the persona
  may not see throws `forbidden`, so a screen can tell "no access" from "not found". What "not
  found" looks like depends on the read:
  - **By its own id** (`getRun`, `getBriefById`, `getConversation`, `getCampaign`,
    `getOrganisation`): an unknown id reads as `null`.
  - **By a parent's id** (`getBrief(runId)`, `getPlan`, `getCreativeSet`, `getCurrentRun(orgId)`,
    `getMessages`, `getCampaignMetrics`, `getMetaConnection`, `listKnowledgeFacts`): an unknown
    parent throws `not_found`. A known parent with nothing yet reads as `null` (or `[]`), for
    example `getPlan` before the plan is generated.
  - Actions on a missing record throw `not_found`.

  Nobody signed in throws `not_signed_in`, except: `getSession`, `listDemoPersonas`, and the
  visitor's intake (`startIntake`, `getIntakeConversation`, `getConversation` and `getMessages` on
  it, `sendMessage` to it, `completeIntake`).
- **Approvals.** `approval.ts` is the map's state diagram: staff approve (`staff_review →
  client_review`), then the client (`client_review → approved`), or the client requests changes
  (`client_review → changes_requested`, comment required). A new version always starts in
  `staff_review` (D8: `draft → staff_review` is automatic). Each step adds an `ApprovalRecord`.
- **Q1 in the data layer.** For a client, `getBrief`, `getPlan`, `getCreativeSet` and the version
  lists leave out versions staff have not approved. When a client's current brief is
  `changes_requested`, the next version is being prepared: show the waiting state, with the old
  version readable.
- **Reads return copies** (`structuredClone`), so a screen can't change the store by mutating what
  it got.

### Several tabs: one shared demo, one session per tab

The natural way to show the workflow is two tabs: the client in one, staff in the other, an
approval in one appearing live in the other. So the store saves the demo and the session apart:

- **The demo** (every record and the clock) goes to `localStorage`, which all tabs share. It is
  saved signed out, so the saved copy is still a valid `DemoState`.
- **The session** (persona and selected workspace) goes to `sessionStorage`, which is per tab, so
  switching workspaces in one tab doesn't change another tab. A new tab starts signed out unless
  `SessionProvider` syncs it from Better Auth.
- In memory the two are still one `DemoState`, so transitions, checkpoints and the schema don't
  know about the split.
- **Live updates.** When another tab saves, the browser fires a `storage` event in this one. The
  store (listening once, from its first read) reloads the demo through the same validate-or-fall-
  back path, keeps this tab's session if it is still valid (`keepValidSession`), and notifies
  every reader. Without this, a tab would keep its stale copy in memory and its next save would
  silently erase the other tab's change.
- A `resetDemo` in one tab resets the demo in every tab; each keeps its own persona where the
  checkpoint still has them.

### Reading demo data in a component (and why the server never renders it)

Demo state exists only in the browser (`localStorage`). If the server rendered it, it would render
the `start` fixtures while the browser had the visitor's saved demo, and React would report a
hydration mismatch. So:

- `store.ts` starts with `import 'client-only'`. Importing the data layer from a Server Component
  **fails the build** ("'client-only' cannot be imported from a Server Component module"), so the
  rule can't be broken by accident. Pages that show demo data are Server Components that render a
  client component, which reads through the hook. Vitest is unaffected: it doesn't use the
  `react-server` condition.
- `useDemoQuery(query, deps)` watches the store version with `useSyncExternalStore`, whose **server
  snapshot is `null`**. On the server and during hydration it always returns `loading`, so the
  first browser render matches the server's HTML exactly. After hydration it runs the query, and
  runs it again after every `commit` anywhere, so every reader updates together.
- Results can arrive out of order when changes come quickly: each run of the hook's effect is
  cancelled by the next (its cleanup sets a flag), so only the latest query's result is kept.
  Earlier data stays on screen while a store change re-runs the query. When `deps` change (another
  run, another brief) the hook is `loading` until the new answer: each result remembers the deps
  it was for, so one run's data never shows as another's.
- A thrown `DemoError` becomes `status: 'error'`; `retry()` runs the query again.

```tsx
'use client';
const brief = useDemoQuery(() => getBrief(runId), [runId]);
if (brief.status === 'loading') return <LoadingState />;
if (brief.status === 'error') return <ErrorState message={t('loadError')} onRetry={brief.retry} />;
```

`/design/demo-data` is a small page that proves this in a real browser (`e2e/demo-data.spec.ts`):
loading states in the server-rendered page, data after hydration, one change updating two cards,
no console errors, broken or blocked `localStorage`. Skeleton A2's specs now cover the hydration
check on the real routes (`e2e/shells.spec.ts`); the page stays for now and can be removed in a
later cleanup.

### Signing in from a test

The session is this tab's `sessionStorage['alias-demo:v1:session']`, a `DemoSession`
(`{ personaId, selectedOrganisationId }`). A Playwright test signs a tab in without clicking by
writing it before the page loads, which is the supported test path (`e2e/support.ts`,
`prepareDemo`):

```ts
await page.addInitScript((session) => {
  window.sessionStorage.setItem('alias-demo:v1:session', JSON.stringify(session));
}, { personaId: 'persona-tanvir', selectedOrganisationId: null });
```

The store validates it like any saved session (`DemoSessionSchema`, then `keepValidSession`), so a
wrong id just means signed out. Keep at least one E2E test that signs in through the real `/sign-in`
UI.

### The delay switch

`simulateWork(kind)` waits `reply` 1.2 s, `generate` 2.5 s, `publish` 2 s. Setting
`globalThis.__ALIAS_DEMO_NO_DELAYS__ = true` makes every delay zero:

- Vitest: `test/setup.ts` sets it for every test file.
- Playwright: `await page.addInitScript(() => { globalThis.__ALIAS_DEMO_NO_DELAYS__ = true; });`
  before `page.goto`.

Actions that wait (`generatePlan`, `generateCreatives`, `publishCampaign`) check their rules
before waiting too, so an invalid click fails at once instead of after the delay.

### Text stored in messages

The AI's scripted questions and replies (`src/mocks/intake-script.ts`) and the `system` messages
("Tanvir Hasan from Alias took over the conversation") are stored as English text in the
`Message`, like any message content a backend would keep. They are not UI strings, so they are not
in `messages/en.json`. If the product ever translates them, `system` messages can move to an
event code plus an `en.json` key.

## Tests

Next to the code (`*.test.ts`), run by `pnpm test:unit`, with delays off and a fresh in-memory
`localStorage` and `sessionStorage` per test (`test-support.ts`; `freshStore(shared, tab)` with the
same storages simulates a reload, a new tab storage a second tab). `store.test.ts` fires fake
`storage` events on a stubbed `window` to check other tabs' saves. `checkpoints.test.ts` loads every checkpoint and checks
it against `DemoStateSchema`, against its row of the map's table (one small assertion helper per
checkpoint), and for full cross-entity consistency (unique ids, foreign keys across all 14 collections including
`publishedPosts`, `postAnalytics`, `clientFacts`, and `conversationReads`, run sequences and stage-to-output prerequisites, and conversation/staff invariants, plus negative tests). `use-demo-query.test.tsx`
runs in happy-dom. `test/demo-images.test.ts` checks that every creative's SVG exists.

## Later

- Request changes on the plan and the creatives (D6 Later): reuse `clientRequestChanges` from
  `approval.ts`, as `briefs.ts` does.
- Staff request changes (`staff_review → changes_requested`, Later in the map).
- Starting run 2 from the insights ("Use for next run"); `completeIntake` refuses an organisation
  that already has a run.
- **Saved demos outlive fixture changes.** A saved state that still passes `DemoStateSchema` is
  kept, so after a fixture fix is merged, earlier visitors see the old fixtures until they press
  **Reset demo**. A fixture change that must reach everyone bumps `STORAGE_KEY` (`alias-demo:v2`).

## Why

- Pure transitions make the rules testable without storage or timers, and let checkpoints replay
  the exact code the app runs.
- Enforcing access and Q1 here means a screen bug can't leak another client's data or an
  unapproved draft, and the rules move with the data layer when it becomes a real API.
- Async functions returning contract types mean swapping one for a real API call later is a small,
  local change.
