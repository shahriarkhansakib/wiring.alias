# AGENTS.md: apps/web

The Next.js 16 app (App Router, `src/` folder, React 19, TypeScript strict). Read the root
`AGENTS.md` first; this file adds the rules for the web app.

## What it does

Every route of the screen map exists (skeleton A2). Skeleton B1 built `/` (the landing page),
`/chat` (the intake), `/app` (Home) and `/app/chat`; B2 built the rest of the client area
(`/app/brief`, `/app/plan`, `/app/creatives`, `/app/settings`, `/app/campaigns` and `[id]`,
`/app/history`); skeleton C built `/admin`, `/admin/inbox`, `/admin/briefs/[id]`,
`/admin/planner`, `/admin/clients` and `[id]` and `/admin/staff`; skeleton D built
`/admin/studio`, `/admin/publishing` and `/admin/campaigns/[id]`, which completes the walking
skeleton. The route groups in `src/app`:

| Group | Routes | Frame |
| --- | --- | --- |
| `(marketing)` | `/`, `/chat`, `/sign-in`, `/sign-up`, `/invite/[token]` | The slim `SiteHeader` (wordmark, Sign in) |
| `(client)` | `/app`, `/app/chat`, `/app/brief`, `/app/plan`, `/app/creatives`, `/app/campaigns` and `[id]`, `/app/history`, `/app/settings` | `RoleGuard` (clients) + `ClientShell` (wraps `AppShell`, D15) |
| `(admin)` | `/admin`, `/admin/inbox`, `/admin/clients` and `[id]`, `/admin/briefs/[id]`, `/admin/planner`, `/admin/studio`, `/admin/publishing`, `/admin/campaigns/[id]`, `/admin/staff` | `RoleGuard` (operators, admins) + `AdminShell` (wraps `AppShell`, D15) |

Outside the groups: `/design` (the internal style guide, `noindex`, with the slim header),
`not-found.tsx` ("Page not found", **Go home** by persona) and `error.tsx` (`ErrorState`, retry).
The **demo toolbar** is rendered by the root layout above every page, with its demo controls only
under `pnpm dev`; other builds show just the theme toggle (see `src/components/AGENTS.md`). The design system
foundation and the component set are in place: tokens, light and dark themes, self-hosted fonts,
next-intl, the shadcn primitives and the Alias components (see the catalogue in
`docs/design-system.md`).

The demo's data is in place too: typed fixtures in `src/mocks` (see its `AGENTS.md`), the creative
SVGs in `public/demo/`, and the data-access layer in `src/lib/data` (see its `AGENTS.md`): one
browser-only store, the actions that move a run through the journey, the access rules, the demo
checkpoints and the `useDemoQuery` hook. `/design/demo-data` (`noindex`) checks the hook in a real
browser.

### The B1 screens

- **`/`** is a server component and reads no demo data: the hero's **Start a free chat**, How it
  works and the placeholder pricing (D11).
- **`/chat`** (`_components/intake-chat.tsx`): reads real session via `SessionProvider`. Signed-in clients go to `/app/chat` (D7) and staff go to their home; anonymous visitors keep scripted intake answers in browser storage (`src/lib/public-intake.ts`, no unauthenticated backend writes or `intake_sessions` table), validate email before continuing into `/sign-up?email=...&next=/app`, and automatically persist their transcript, initial `brief`-stage campaign, and `chat` knowledge facts once authenticated with an organisation.
- **`/app`** (`_components/home-overview.tsx`) and **`WorkspaceSwitcher`** (`src/components/shell/workspace-switcher.tsx`): wired to the real Tenancy & Campaigns REST APIs via `src/lib/organisations-api.ts` and `WorkspaceProvider` (`src/components/workspace-provider.tsx`, mounted in `(client)/layout.tsx` around `ClientShell` and `FloatingChat`). A newly signed-up client with 0 organisations sees a blank onboarding form to create their first workspace (`POST /api/v1/organisations`). `WorkspaceSwitcher` lists only the user's real organisations and offers **Create workspace** until `MAX_ORGANISATIONS_PER_USER` (5), then displays a clear limit message. Visiting `/app?org=<id>` for an organisation the client does not belong to renders `PageNotFound`.
- **`/app/chat`** (`_components/client-chat.tsx`) and **`FloatingChat`** (`_components/floating-chat.tsx`, via `ClientChatThread` and `useClientChat`): wired to the real Conversations REST API via `src/lib/client-chat-api.ts` (zero mock data or UUID-vs-slug fallbacks). Blank organisations show `"No conversation yet"` + `"Start a conversation"`, 0-organisation users see workspace guidance, active threads show real backend handler state (`AI answering` / `Waiting for staff` / `Staff answering`), and `FloatingChat` stays synced with `/app/chat` without creating duplicate conversations.
- `src/app/_components/conversation-log.tsx` is the message list the chats share (`role="log"`,
  `ChatBubble` with a `viewer` prop, `client` by default, the typing indicator). A screen part,
  not a catalogue component.

### The B2 screens (client area)

Same pattern as C: a server page with the `<h1>` (`screens.titles`), one client component reading
through `useDemoQuery`, one `en.json` namespace per screen (`clientBrief`, `clientPlan`,
`clientCreatives`, `clientSettings`, `clientCampaigns`, `clientCampaign`, `clientHistory`) plus
`clientRun` for the shared parts in `src/app/(client)/app/_components/`: `readCurrentRun()` (the
selected workspace and its current run, D3), `WaitingState` (Q1: "The Alias team is preparing
this") and `NoRunState` (no run yet: Go to chat). The parts both areas use are in
`src/app/_components/`: `ApproveDialog` (the confirm `Dialog`), `DetailField` and
`CampaignStatusBadge` (strings in `campaignStatus`). Every page's tab title comes from
`screenMetadata` (`src/components/shell/screen-metadata.ts`).

- **`/app/brief`** (`client-brief.tsx`): the data layer already leaves out unapproved versions
  (Q1), so the screen decides from the visible ones: none, or the latest `changes_requested`
  (the next version is with staff) → `WaitingState`; `client_review` → **Approve** (then `/app`)
  and **Request changes** (`request-changes-dialog.tsx`: a required comment, checked on submit
  with `noValidate`, so an empty or spaces-only one shows our message under the field, with
  `aria-invalid` and `aria-describedby`); `approved` → read-only and **See your next step**.
  Earlier versions are listed below, newest first, each with the client's comment.
- **`/app/plan`** and **`/app/creatives`**: the same states; the plan's split is a `Table`, the
  creatives a list of `CreativePreview`s; **Approve** / **Approve all** go back to `/app`.
- **`/app/settings`** (`client-settings.tsx`, `connect-meta-dialog.tsx`) and **`ClientShell`** (`src/components/shell/client-shell.tsx`): wired completely to the real REST APIs and Better Auth with zero `@/lib/data` imports. Meta reads/writes via `getMetaConnectionApi`, `connectMetaApi`, and `disconnectMetaApi` (`src/lib/publishing-api.ts`) using a simulated two-step consent dialog where the user types ad account name, ad account ID, and Facebook Page name; plain members see the status with connect/disconnect disabled and a short reason (`canManage` on `ApiMetaConnectionResponse`). Business renames the workspace via `PATCH /api/v1/organisations/{id}` (`renameWorkspace` on `WorkspaceProvider`) and updates `WorkspaceSwitcher` immediately. Profile displays real name and email from `useSession()` and updates the display name via `authClient.updateUser({ name })` + `session.refresh()`. `ClientShell` derives the Settings attention indicator from real campaigns and Meta connection status.
- **`/app/campaigns`** (`client-campaigns.tsx`) and **`/app/campaigns/[id]`** (`client-campaign-workspace.tsx`, `client-campaign-brief-step.tsx`, `client-campaign-budget-step.tsx`): wired to the real REST API via `src/lib/client-campaigns-api.ts`, `src/lib/briefs-api.ts`, and `src/lib/plans-api.ts` (`GET/POST /api/v1/organisations`, `GET/POST /api/v1/organisations/{id}/campaigns`, `GET /api/v1/organisations/{id}/campaigns/{campaignId}`, `GET /api/v1/organisations/{id}/briefs`, `POST /api/v1/organisations/{id}/briefs/{briefId}/approve`, `POST .../request-changes`, `GET /api/v1/organisations/{id}/plans`, `POST /api/v1/organisations/{id}/plans/{planId}/approve`, `POST .../request-changes`). `/app/campaigns` supports workspace switching, search + 4-step filter, empty state, and creating a campaign (plus workspace creation fallback when a new client has none yet). `/app/campaigns/[id]` renders the four steps (**Brief**, **Budget**, **Creatives**, **Live**, D18): the **Brief** and **Budget** steps enforce Q1 client visibility (hiding `staff_review` drafts until staff send to client), connect the two-sided D6 approval / required-comment change-request workflow, unlock **Creatives** on plan approval, and show immutable earlier versions newest first; remaining steps keep clean empty states until B3. Non-UUID legacy demo slugs (`campaign-1`, `?org=org-...`) keep falling back to `DemoClientCampaignWorkspace` until B3 migrates creatives/results.
- **`/app/history`**: `RealClientHistory` reads knowledge facts (`knowledge-facts-api.ts`), briefs (`briefs-api.ts`), and latest budget plan totals (`plans-api.ts`) for UUID campaigns, with **Start a new chat**.

### The C screens (admin panel)

Each page is a server component with the `<h1>` that renders one client component reading
through `useDemoQuery`. Shared admin parts live in `src/app/(admin)/admin/_components/`
(`assignedStaffNames`); `ApproveDialog` (the primary approve button, its confirm `Dialog` and
toasts) is in `src/app/_components/`, shared with the client area. Strings: one namespace per screen (`adminDashboard`, `adminInbox`,
`adminBrief`, `adminPlanner`, `adminClients`, `adminClient`, `adminStaff`) plus `adminLabels`
(run stage, conversation state, Meta status, placement, role).

- **`/admin`** (`staff-dashboard.tsx`): **Open inbox** and five independent cross-client work sections fetched once per section in parallel (Chats from `GET /api/v1/conversations?waitingForStaff=true`, Briefs from `GET /api/v1/brief-queue`, Plans from `GET /api/v1/planner-queue?waitingForStaff=true`, Creatives from `GET /api/v1/creative-queue?waitingForStaff=true`, Publishing from `GET /api/v1/publishing-queue?readyToPublish=true`). Each number is `pagination.total` of work that waits for staff right now; the Planner, Studio and Publishing pages ask without the filter and also list the rest. Each section has its own error + retry state so one failing section never blanks the rest of the dashboard, and every item displays organisation + campaign name and opens the matching campaign step. Zero `@/lib/data` imports.
- **`/admin/inbox`** (`operator-inbox.tsx` + `campaign-brief-panel.tsx` + `suggestions-panel.tsx`): full-page Messenger-style inbox wired to the real Conversations, Organisations, Campaigns, and Client Facts REST APIs via `src/lib/admin-inbox-api.ts` and `src/lib/admin-facts-api.ts` (`GET /api/v1/conversations`, `GET /api/v1/organisations/{id}/conversations/{conversationId}`, `POST .../messages`, `POST .../take-over`, `POST .../hand-back`, `POST .../read`, `GET/PATCH /api/v1/organisations/{id}/client-facts`, pure helpers in `src/lib/client-facts-helpers.ts`). `AdminShell` hides main nav here and renders **Return to dashboard** back to `/admin`, keeping `DemoToolbar`. The page header has the **Unread** toggle beside `Inbox` and **Return to dashboard**; the ~420px left panel stacks case-insensitive search, channel filter tabs (`All`, `Website`, `WhatsApp`, `Messenger`, `Instagram` with `--channel-*` accents restricted to the 4 allowed Inbox places), and the newest-first conversation list (`lastMessageAt`), with no auto-select on initial load (`"No conversation selected"` on desktop; list-only on mobile until tapped) and per-staff read tracking (`POST .../read`). The selected conversation is in `?conversation=<id>`; takeover `Switch` calls `takeOverAdminConversation` / `handBackAdminConversation` (handler state `ai_handling` / `staff_handling` with `handlerUserId`). The 360px right inspector (and `< xl` `Sheet`) hosts **Details**, **Campaign brief** (`CampaignBriefPanel`: `inboxBriefOf` 20 fields in 9 sections, `coreRequirementsOf` 6 core requirements, **Ask client** question prefill gated by active staff takeover, and inline pencil editing on every field via `PATCH .../client-facts`, prefilled with the saved value), and **Suggestions** (`SuggestionsPanel` showing `Demo suggestions` scripted templates via `inboxSuggestionsOf` in strict `a → d` priority order without auto-sending).
- **`/admin/briefs/[id]`** (`staff-brief-review.tsx`, `brief-version-history.tsx`): wired directly to the real Briefs API (`src/lib/briefs-api.ts` — `GET /api/v1/organisations/{id}/briefs/{briefId}`, `GET .../briefs?campaignId=...`, `POST .../approve`, without `RecordAccess` mock checks). Shows all immutable brief fields, review timestamps, answered client change request, **Approve** (`internalOnly: true`) and **Send to client** (`staff_review → client_review`) on the latest version only (historical versions stay read-only and link to the current version), plus **Brief version history** ordered newest first (`Latest` vs `Viewing` badges and read-only **Inspect version** links). Renders `PageNotFound` for unknown or non-UUID ids.
- **`/admin/planner`** (`budget-planner.tsx`): wired to `GET /api/v1/planner-queue` (`src/lib/plans-api.ts`) for signed-in staff (`RealBudgetPlanner`), rendering oldest-first queued campaigns with pagination, empty state (`"No campaigns waiting"`), and row links into `/admin/campaign?organisation=...&campaign=...&step=budget`; keeps `LegacyDemoBudgetPlanner` (`listPlannerQueue()`) unchanged for legacy `?run=run-...` slugs or `e2e-seeded` demo sessions until `#152`.
- **`/admin/clients`** (`client-list.tsx`) and **`/admin/clients/[id]`** (`client-detail.tsx`, `client-facts-tab.tsx`, `knowledge-facts-tab.tsx`): wired to the real Tenancy, Campaigns, Conversations, Client Facts, and Knowledge Facts REST APIs (`GET /api/v1/organisations`, `GET /api/v1/organisations/{id}`, `GET /api/v1/organisations/{id}/campaigns`, `GET /api/v1/organisations/{id}/client-facts`, `GET/POST/PATCH/DELETE /api/v1/organisations/{id}/knowledge-facts`) via `src/lib/organisations-api.ts` and `src/lib/admin-facts-api.ts`. Every admin sees all client organisations, with `Overview`, read-only `Client facts` (45 fields with **Ask in chat** deep links), and interactive `Knowledge base` CRUD tabs, loading, empty, search, error/retry, and `PageNotFound` states on invalid/404 IDs.
- **`/admin/staff`** (admins only, Q2): the real platform administrator roster (`staff-list.tsx`) from `GET /api/v1/platform/admins` (`src/lib/platform-admins-api.ts`), **Open inbox**, and the **Staff invites** panel (`StaffInvites`) to create, copy, list, and revoke single-use invite links. **`/invite/[token]`** is the public accept page (sends signed-out visitors to `/sign-in?next=...`, then back to accept). Zero `@/lib/data` imports.

### The D screens (admin panel)

The same pattern, with the namespaces `adminStudio`, `adminPublishing` and `adminCampaign`.

- **`/admin/studio`** (`creative-studio.tsx`): read-only paginated cross-client overview backed by `GET /api/v1/creative-queue` (`fetchCreativeQueue` in `src/lib/creatives-api.ts`). Each row shows organisation + campaign name and opens `/admin/campaign?...&step=creatives` (no approve, edit, or regenerate actions on this overview). Zero `@/lib/data` imports.
- **`/admin/publishing`** (`publishing-queue.tsx`): read-only paginated cross-client overview backed by `GET /api/v1/publishing-queue` (`listPublishingQueueApi` in `src/lib/publishing-api.ts`), listing both campaigns ready to publish (with missing prerequisites) and live/paused/ended campaigns. Each row opens `/admin/campaign?...&step=live`. Zero `@/lib/data` imports.
- **`/admin/campaign`** (`campaign-hierarchy-directory.tsx`, `admin-campaign-workspace.tsx`, `admin-campaign-brief-step.tsx`, `admin-campaign-budget-step.tsx`, `admin-campaign-creatives-step.tsx`, `api-creative-board.tsx`): wired to the real REST API via `src/lib/admin-campaigns-api.ts`, `src/lib/briefs-api.ts`, `src/lib/plans-api.ts`, and `src/lib/creatives-api.ts` (`GET /api/v1/organisations`, `GET /api/v1/organisations/{id}/campaigns`, single-record `GET`s, `GET/POST .../briefs`, `POST .../briefs/{briefId}/approve`, `GET/POST .../plans`, `POST .../plans/{planId}/approve`, `GET/POST/PATCH .../creative-sets*`, and `/creative-board*`). The directory lists campaigns across every organisation visible to the signed-in admin/staff user with client, stage, and search filters, empty state, and error/retry. Opening `?organisation=<uuid>&campaign=<uuid>` renders the four-step workspace (**Brief**, **Budget**, **Creatives**, **Live**, D18) landed on `campaign.step`: **Brief** runs the real briefs API and, when a required client fact is missing, lists the missing facts with a link to the client's conversation in the Inbox (or a text when the client has no conversation yet); **Budget** runs the real budget plans API (`AdminCampaignBudgetStep`: generate when brief is approved or disabled with reason otherwise, internal sign-off, send to client, read-only `client_review`/`changes_requested`/`approved`, client comment & immutable version history with `&plan=<id>`); **Creatives** runs the real creative board and versioned creative sets, gating **Generate creatives** behind an approved budget plan (`campaign.stage` >= `'creatives'`, disabled with reason otherwise, and handling `409` cleanly); **Live** (`AdminCampaignLiveStep` and `ClientCampaignLiveStep` via `src/lib/publishing-api.ts`) handles the readiness checklist (brief, budget, creatives approved, Meta connected), publish gating, Pause/Resume/End (End with confirmation; owners can Pause/Resume), manual results entry (BDT → integer poisha) with Edit and Delete for each recorded period (staff only, `CampaignResultsForm` is shared by entry and edit), metrics snapshots (newest first, safe CTR/CPC), D14 insights split, and an honest empty state for post analytics. Legacy `?client=org-...` slugs fall back to `DemoAdminCampaignWorkspace` (`demo-admin-campaign-workspace.tsx`, keeping `creative-board.tsx` intact until `#152`).
- **`/admin/campaigns/[id]`** (`staff-campaign.tsx`, inside `RecordAccess`): the six
  `MetricTile`s, the insights agent's summary and findings, the **next-run recommendations**
  (staff only, D14), a disabled "Use for next run" labelled "Coming later", and **Open client**
  (D5). A live campaign without results shows "No results yet".

Under `pnpm dev`, the campaign's 14 days pass with the demo toolbar's **Skip to results** (see
`src/components/AGENTS.md`); no product screen moves time.

### Access in the browser

Authentication uses Better Auth (`/api/auth/*`, `src/lib/auth-client.ts`) and `SessionProvider` (`src/components/session-provider.tsx`), which reads `GET /api/v1/access-context` and syncs the demo store persona until B2–B5 replace mock data:

- `RoleGuard` (in each group's layout): `/app/*` needs a client (`principalType: 'user'`), `/admin/*` a platform admin (`principalType: 'admin'`); signed-out visitors go to `/sign-in`, and authenticated users in the wrong area see an access-refused state with a link back to their home. When `principalType === 'admin'` and `mfaRequired` is `true`, `RoleGuard` renders `MfaSetupGate` (`src/components/shell/mfa-setup-gate.tsx`) to require TOTP enrollment before showing admin features. `/admin/staff` has its own `RoleGuard` for `super_admin` only (Q2), which shows "This page is for admins" to a `platform_admin`.
- `RecordAccess` (in each `[id]` page): asks the data layer for the record. `forbidden` shows
  "You don't have access to this client"; `null` shows "Page not found" inside the shell
  (Next's `notFound()` is documented for Server Components only, so it isn't used here).
- Both show `LoadingState` until the session is known (`loading` on the server and during hydration), so
  the wrong screen never flashes.

`src/lib` also holds `persona-home.ts` (`homeForPrincipal`, `roleFromAccess`, `homeFor`) and
`initials.ts` (people are shown by initials).

## How it works

- **API mount (`src/app/api/[...path]/route.ts`):** mounts `@alias/api`'s `createApiApp(container)` on the Node.js runtime for `GET`, `POST`, `PUT`, `PATCH`, `DELETE`, `OPTIONS` and `HEAD`. `runtime.ts` creates the container lazily once per process (via `Symbol.for('alias.api.runtime')` on `globalThis`), so `next build` requires no database connection and HMR reuses the pool. `pnpm lint:arch` allows `@alias/api` only in `src/app/api/**` and still bans server libraries (`pg`, `drizzle-orm`, `hono`, `better-auth`, etc.) and Node server built-ins everywhere in `apps/web/src`.
- **Next.js docs:** Next 16 differs from what most AI tools were trained on. Before writing
  Next.js code, read the matching guide in `node_modules/next/dist/docs/` (the docs for the
  installed version, from this folder). `next.config.ts` turns off `next dev`'s own generated
  blocks in this file (`agentRules: false`, `experimental.agentUpgrade: false`); this line
  replaces them.
- `src/app/layout.tsx` is the root layout (`<html lang="en">`); `src/app/(marketing)/page.tsx` is `/`.
- Import app code through the `@/` alias (`@/lib/data/briefs` means `src/lib/data/briefs`), set in
  `tsconfig.json`.
- `@alias/contracts` is a workspace dependency. It is compiled to `dist/` by its own `build`, which
  Turborepo runs before `dev`, `build` and `typecheck` here (`dependsOn: ["^build"]`), so Next
  imports plain JavaScript and needs no `transpilePackages`. While `pnpm dev` runs, a change in
  `packages/contracts` needs `pnpm --filter @alias/contracts build` (or a restart of `pnpm dev`).
- `pnpm --filter @alias/web typecheck` runs `next typegen` (route types) and then `tsc`.
- **Styling** ([ADR 0001](../../docs/adr/0001-styling-system.md)): Tailwind CSS v4 through
  PostCSS (`postcss.config.mjs`, no `tailwind.config.*`). Token values live only in
  `src/styles/tokens.css` (`:root` light, `.dark` dark); `src/app/globals.css` maps them into
  Tailwind with `@theme inline` and holds the base styles, the one `:focus-visible` outline and the
  reduced-motion rule. shadcn/ui components are in `src/components/ui` (`components.json`).
- **Themes:** next-themes (`src/components/theme-provider.tsx`) puts `.dark` on `<html>`, follows
  the system setting by default and sets the class before paint, so there is no flash.
- **Fonts** (`src/app/fonts.ts`): Geist Sans and Mono from the `geist` package, and Noto Sans
  Bengali (Bengali subset, from `@fontsource-variable/noto-sans-bengali`) for `৳`, all through
  next/font, so nothing is downloaded from another host.
- **Text:** next-intl without i18n routing: `src/i18n/request.ts` fixes the locale to `en` and
  loads `messages/en.json`, with the time zone fixed to `Asia/Dhaka` so dates format the same on
  the server and in the browser; `src/global.d.ts` types the keys, so a mistyped key fails
  `pnpm typecheck`. Server components use `getTranslations`, client components `useTranslations`.

**Response headers.** `next.config.ts` sends one set of standard headers (framing, content type,
referrer, permissions, HTTPS) with every page and every `/api/*` response. There is no
`script-src`: Next.js and next-themes use inline scripts, and nonces would make every page render
on each request. A new feature that needs the camera, an embedded frame or a form that posts to
another site has to change that list. `response-headers.spec.ts` covers it.

## Rules

- **Real B1 API + no external calls.** Auth (`/api/auth/*`), access context
  (`/api/v1/access-context`), and platform-admin/staff-invite flows call the mounted same-origin
  Hono API (`/api/*`). Never call external LLM or Meta endpoints. Business data still mocked until
  B2–B5 goes through `src/lib/data`; nothing else in `src/` imports `src/mocks` (fixtures in
  `src/mocks` may import each other). `pnpm lint:arch` enforces this, allows `@alias/api` only in
  `src/app/api/**`, and rejects server libraries anywhere else in `apps/web` and Node's file,
  process and network built-ins in `src/`. Config files (`next.config.ts`, `playwright.config.ts`)
  may use Node.
- Server Components by default; `'use client'` only where interaction needs it.
- Every interactive element is keyboard-reachable, has an accessible name and a visible focus
  state. Layouts leave room for longer text (Bangla later).
- Every user-facing string comes from `messages/en.json`. No hard-coded colours, font sizes,
  shadows or strings in pages and components; use the tokens (`docs/design-system.md`).
  `test/hard-coded-values.test.ts` enforces the design-value part.

## Tests

Vitest unit tests: `pnpm --filter @alias/web test:unit`. `test/setup.ts` turns the simulated
delays off for every file. The data layer's tests sit next to it in `src/lib/data/*.test.ts` (see
its `AGENTS.md`; the hook test runs in happy-dom). Tests that read files live in `test/` (outside
`src/`, which may not use `fs`); `demo-images.test.ts` checks every creative's SVG exists. `contrast.test.ts` checks the WCAG contrast of the
text, focus-ring and input-outline pairs in both themes; `hard-coded-values.test.ts` rejects design values written into
`src/app` and `src/components`; `components.test.tsx` renders components to HTML with
`react-dom/server` (no DOM) to check `Money`, `ChatBubble`, `CreativePreview`, `MetricTile` and
`DesignSystemLink`
(`next/navigation` mocked). `src/lib/navigation-helpers.test.ts` covers the shells' pure helpers
(`homeFor`, `initialsOf`, `isCurrentPath`, the session-navigation move); `src/lib/floating-position.test.ts`
covers floating chat clamping, drag detection and safe storage; `src/lib/campaign-rates.test.ts`
the derived CTR and CPC.

Playwright tests live in `e2e/`, in happy / edge / error sections. `support.ts` holds the shared
helpers: `prepareDemo(page, persona?, organisationId?)` turns the delays off and signs the tab in
by writing its session to `sessionStorage` before the page loads. `seedCheckpoint(page, id,
{ persona })` builds a checkpoint in Node with the data layer's own replay and writes it to
`localStorage` before the page loads (once per tab, so a reload keeps the test's changes);
`seedDemo(page, state)` does the same for a state a test builds with the pure `apply…`
transitions (for example a live campaign without its results). Start new specs this way, the
specs run on a production build, which has no demo controls. **`journey.spec.ts` is the
whole-workflow test** against the real API and local PostgreSQL: three isolated browser contexts
(client, staff, and a second isolated client), from `/sign-up`, workspace creation, campaign
creation, `/app/chat`, Brief, Budget (with a change request and v2 replacement), Creatives,
simulated Meta connection in `/app/settings`, publishing, and manual results entry through to
client results visibility, reload persistence, and cross-tenant isolation. Keep it passing without
`page.route` mocks or demo-store seeding and under about two minutes. `admin-screens.spec.ts` (dashboard, clients, staff and the D2 access
rule), `admin-inbox.spec.ts` (real Conversations, Organisations, and Client Facts APIs: channel tabs, search, per-staff read tracking, takeover/reply/hand-back, Campaign brief inline edits + sync to `/admin/clients/[id]`, Suggestions state machine, channel colours, 375px + axe), `admin-clients-facts.spec.ts` (real Client Facts 45-field sync and Knowledge Facts create/edit/delete, org isolation, validation, error/retry, and 375px + axe), `admin-brief.spec.ts` (real Briefs API & PostgreSQL: deterministic v1 generation, `internalOnly` sign-off + `Send to client`, Q1 draft hiding, client required-comment change request creating immutable v2, version history ordering, historical read-only enforcement, cross-tenant & role checks, error/retry, and 375px + axe), `admin-planner.spec.ts` cover the C screens, with axe in both themes; `admin-studio.spec.ts`, `admin-publishing.spec.ts` (the blocked state, D9) and
`admin-campaign.spec.ts` (the story's numbers, the recommendations for staff only, D14) cover D's
the same way.
`landing.spec.ts`, `intake-chat.spec.ts`, `client-home.spec.ts` and `client-chat.spec.ts` cover
the B1 screens (each with 375px and axe in both themes); `client-brief.spec.ts` (approve, request
changes, v2 after a staff tab approves it, the required comment), `client-plan-creatives.spec.ts`,
`client-settings.spec.ts` (Connect Meta) and `client-results.spec.ts` (the story's numbers, D14,
history, Kanchan Catering's empty states) cover B2's, the same way. `routes.spec.ts` walks every route once as the
persona who should see it, then the guards (signed out on every route, the wrong role once per
shell, "no access", unknown ids and routes). `shells.spec.ts` covers the navigation and the
current page, the workspace switcher, sign-out, 375px and the Sheets, hydration warnings and axe on
both shells. `demo-toolbar.spec.ts` checks that a production build shows the theme toggle and no demo
control, and pushes the page down at 375px; `test/demo-toolbar.test.tsx` covers the development
toolbar. `sign-in.spec.ts` covers real Better Auth sign-in, inline
errors, and axe on `/sign-in` and the 404 page. `smoke.spec.ts` (the landing page
and 404), `header.spec.ts` (the slim header's wordmark and Sign in links, working without
JavaScript), `theme.spec.ts` (the toggle, system default,
persistence, no flash, keyboard),
`components.spec.ts` (keyboard, focus, toasts, chat alignment and time zone, 375px for the new
components), `demo-data.spec.ts` (`/design/demo-data`: loading states from the server, data after
hydration with no console errors, one change updating two cards, two tabs keeping their own
persona, corrupted or blocked `localStorage`, 375px, axe in both themes) and `design.spec.ts` (`/design`, 375px width, the `৳` font through Chromium's DevTools protocol,
console errors in the production build, external requests and axe WCAG 2.2 AA scans in both
themes, also with a Dialog and a Sheet open). React's development-only warnings don't show in a production build, so check the
console under `pnpm dev` by hand when you change the theme setup.
`pnpm test:e2e` builds the app (through Turborepo) and runs them against `next start` on port 3100,
so they do not clash with `pnpm dev` on 3000. CI runs them with **two workers**
(`workers: process.env.CI ? 2 : 1`): files are spread over the workers, tests in one file still
run in order, and every spec seeds its own state per tab, so none depends on another. Locally it
stays one worker. If CI starts to flake, go back to one worker and say why here. Install the browser once with
`pnpm --filter @alias/web exec playwright install chromium`.

## Why

A production build in the smoke tests catches what `next dev` hides (static rendering, build-time
type errors). Port 3100 and starting Next directly (not through `pnpm exec`) follow the main Alias
repo, where `pnpm exec` left an orphaned server that hung CI.

### Creative image uploads

- `src/lib/creatives-api.ts` exports `uploadCreativeMedia(organisationId, file, onProgress?)` (`XMLHttpRequest` multipart upload to `POST /api/v1/organisations/{id}/media` with byte progress).
- `src/app/(admin)/admin/campaign/_components/creative-image-upload.tsx` is the reusable upload control (client-side type & 4 MiB checks, progress bar, preview, optional alt text input, inline error + `Retry`). It is wired into `EditApiCreativeDialog` (`admin-campaign-creatives-step.tsx`) and `api-creative-board.tsx`.
- `api-creative-board.tsx` no longer imports `BOARD_ASSET_PRESETS` from `@/lib/data/creative-board` (zero mock imports on the real creative board).
