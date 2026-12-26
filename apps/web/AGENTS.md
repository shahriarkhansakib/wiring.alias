# AGENTS.md: apps/web

The Next.js 16 app (App Router, `src/` folder, React 19, TypeScript strict). Read the root
`AGENTS.md` first; this file adds the rules for the web app.

## What it does

The route groups in `src/app`:

| Group | Routes | Frame |
| --- | --- | --- |
| `(marketing)` | `/`, `/chat`, `/sign-in`, `/sign-up`, `/invite/[token]` | The slim `SiteHeader` (wordmark, theme toggle, Sign in) |
| `(client)` | `/app`, `/app/chat`, `/app/campaigns` and `[id]`, `/app/history`, `/app/settings` | `RoleGuard` (clients) + `ClientShell` (wraps `AppShell`, D15) |
| `(admin)` | `/admin`, `/admin/inbox`, `/admin/clients` and `[id]`, `/admin/briefs/[id]`, `/admin/campaign`, `/admin/planner`, `/admin/studio`, `/admin/publishing`, `/admin/staff` | `RoleGuard` (operators, admins) + `AdminShell` (wraps `AppShell`, D15) |

Outside the groups: `/design` (the internal style guide, `noindex`, with the slim header),
`not-found.tsx` ("Page not found", **Go home** by persona) and `error.tsx` (`ErrorState`, retry).
Every screen reads and writes the real API through the clients in `src/lib/<area>-api.ts`. There is
**no demo data**: a new user sees their own name and only empty states. Tokens, light and dark
themes, self-hosted fonts, next-intl, the shadcn primitives and the Alias components are described in
`docs/design-system.md`.

### Public pages, Home and chat

- **`/`** is a server component: the hero's **Start a free chat**, How it
  works and the placeholder pricing (D11).
- **`/chat`** (`_components/intake-chat.tsx`): reads real session via `SessionProvider`. Signed-in clients go to `/app/chat` (D7) and staff go to their home; anonymous visitors keep scripted intake answers in browser storage (`src/lib/public-intake.ts`, no unauthenticated backend writes or `intake_sessions` table), validate email before continuing into `/sign-up?email=...&next=/app`, and automatically persist their transcript, initial `brief`-stage campaign, and `chat` knowledge facts once authenticated with an organisation.
- **`/app`** (`_components/home-overview.tsx`) and **`WorkspaceSwitcher`** (`src/components/shell/workspace-switcher.tsx`): wired to the real Tenancy & Campaigns REST APIs via `src/lib/organisations-api.ts` and `WorkspaceProvider` (`src/components/workspace-provider.tsx`, mounted in `(client)/layout.tsx` around `ClientShell` and `FloatingChat`). A newly signed-up client with 0 organisations sees a blank onboarding form to create their first workspace (`POST /api/v1/organisations`). `WorkspaceSwitcher` lists only the user's real organisations and offers **Create workspace** until `MAX_ORGANISATIONS_PER_USER` (5), then displays a clear limit message. Visiting `/app?org=<id>` for an organisation the client does not belong to renders `PageNotFound`.
- **`/app/chat`** (`_components/client-chat.tsx`) and **`FloatingChat`** (`_components/floating-chat.tsx`, via `ClientChatThread` and `useClientChat`): wired to the real Conversations REST API via `src/lib/client-chat-api.ts`. Blank organisations show `"No conversation yet"` + `"Start a conversation"`, 0-organisation users see workspace guidance, active threads show real backend handler state (`AI answering` / `Waiting for staff` / `Staff answering`), and `FloatingChat` stays synced with `/app/chat` without creating duplicate conversations.
- **New messages without a reload:** while a chat is on screen, `/app/chat`, `FloatingChat` and `/admin/inbox` ask the API for changes every 5 seconds, and at once when the tab is shown again (`src/app/_components/use-chat-refresh.ts`, rules in `src/lib/chat-refresh.ts`). A hidden tab asks nothing. The messages of a conversation are loaded again only when its `updatedAt` changed, and are merged by id, so an older answer never replaces a newer state. Polling, not a socket: the app runs as Vercel functions, which don't keep a connection open.
- `src/app/_components/conversation-log.tsx` is the message list the chats share (`role="log"`,
  `ChatBubble` with a `viewer` prop, `client` by default, the typing indicator). A screen part,
  not a catalogue component.

### The rest of the client area

A server page with the `<h1>` (`screens.titles`) renders one client component. The parts both areas
share are in `src/app/_components/`: `ApproveDialog` (the confirm `Dialog`) and `DetailField`. Every
page's tab title comes from `screenMetadata` (`src/components/shell/screen-metadata.ts`).

- **`/app/settings`** (`client-settings.tsx`, `connect-meta-dialog.tsx`) and **`ClientShell`** (`src/components/shell/client-shell.tsx`): wired to the real REST APIs and Better Auth. Meta reads/writes via `getMetaConnectionApi`, `connectMetaApi`, and `disconnectMetaApi` (`src/lib/publishing-api.ts`) using a simulated two-step consent dialog where the user types ad account name, ad account ID, and Facebook Page name; plain members see the status with connect/disconnect disabled and a short reason (`canManage` on `ApiMetaConnectionResponse`). Business renames the workspace via `PATCH /api/v1/organisations/{id}` (`renameWorkspace` on `WorkspaceProvider`) and updates `WorkspaceSwitcher` immediately. Profile displays real name and email from `useSession()` and updates the display name via `authClient.updateUser({ name })` + `session.refresh()`. `ClientShell` derives the Settings attention indicator from real campaigns and Meta connection status.
- **`/app/campaigns`** (`client-campaigns.tsx`) and **`/app/campaigns/[id]`** (`client-campaign-workspace.tsx`, `client-campaign-brief-step.tsx`, `client-campaign-budget-step.tsx`): wired to the real REST API via `src/lib/client-campaigns-api.ts`, `src/lib/briefs-api.ts`, and `src/lib/plans-api.ts` (`GET/POST /api/v1/organisations`, `GET/POST /api/v1/organisations/{id}/campaigns`, `GET /api/v1/organisations/{id}/campaigns/{campaignId}`, `GET /api/v1/organisations/{id}/briefs`, `POST /api/v1/organisations/{id}/briefs/{briefId}/approve`, `POST .../request-changes`, `GET /api/v1/organisations/{id}/plans`, `POST /api/v1/organisations/{id}/plans/{planId}/approve`, `POST .../request-changes`). `/app/campaigns` supports workspace switching, search + 4-step filter, empty state, and creating a campaign (plus workspace creation fallback when a new client has none yet). `/app/campaigns/[id]` renders the four steps (**Brief**, **Budget**, **Creatives**, **Live**, D18): the **Brief** and **Budget** steps enforce Q1 client visibility (hiding `staff_review` drafts until staff send to client), connect the two-sided D6 approval / required-comment change-request workflow, unlock **Creatives** on plan approval, and show immutable earlier versions newest first; an id that is not a UUID, or a campaign of another organisation, shows `PageNotFound`.
- **`/app/history`** (`client-history.tsx`): the organisation's knowledge facts (add, edit, delete) and its campaigns with their brief and budget (`admin-facts-api.ts`, `briefs-api.ts`, `plans-api.ts`), with **Start a new chat**.

### The admin panel

Each page is a server component with the `<h1>` that renders one client component. Strings: one
namespace per screen (`adminDashboard`, `adminInbox`, `adminBrief`, …) plus `adminLabels`.

- **`/admin`** (`staff-dashboard.tsx`): **Open inbox** and five independent cross-client work sections fetched once per section in parallel (Chats from `GET /api/v1/conversations?waitingForStaff=true`, Briefs from `GET /api/v1/brief-queue`, Plans from `GET /api/v1/planner-queue?waitingForStaff=true`, Creatives from `GET /api/v1/creative-queue?waitingForStaff=true`, Publishing from `GET /api/v1/publishing-queue?readyToPublish=true`). Each number is `pagination.total` of work that waits for staff right now; the Planner, Studio and Publishing pages ask without the filter and also list the rest. Each section has its own error + retry state so one failing section never blanks the rest of the dashboard, and every item displays organisation + campaign name and opens the matching campaign step.
- **`/admin/inbox`** (`operator-inbox.tsx` + `campaign-brief-panel.tsx` + `suggestions-panel.tsx`): full-page Messenger-style inbox wired to the real Conversations, Organisations, Campaigns, and Client Facts REST APIs via `src/lib/admin-inbox-api.ts` and `src/lib/admin-facts-api.ts` (`GET /api/v1/conversations`, `GET /api/v1/organisations/{id}/conversations/{conversationId}`, `POST .../messages`, `POST .../take-over`, `POST .../hand-back`, `POST .../read`, `GET/PATCH /api/v1/organisations/{id}/client-facts`, pure helpers in `src/lib/client-facts-helpers.ts`). `AdminShell` hides main nav here and renders **Return to dashboard** back to `/admin`. The page header has the **Unread** toggle beside `Inbox` and **Return to dashboard**; the ~420px left panel stacks case-insensitive search, channel filter tabs (`All`, `Website`, `WhatsApp`, `Messenger`, `Instagram` with `--channel-*` accents restricted to the 4 allowed Inbox places), and the newest-first conversation list (`lastMessageAt`), with no auto-select on initial load (`"No conversation selected"` on desktop; list-only on mobile until tapped) and per-staff read tracking (`POST .../read`). The selected conversation is in `?conversation=<id>`; takeover `Switch` calls `takeOverAdminConversation` / `handBackAdminConversation` (handler state `ai_handling` / `staff_handling` with `handlerUserId`). The 360px right inspector (and `< xl` `Sheet`) hosts **Details**, **Campaign brief** (`CampaignBriefPanel`: `inboxBriefOf` 20 fields in 9 sections, `coreRequirementsOf` 6 core requirements, **Ask client** question prefill gated by active staff takeover, and inline pencil editing on every field via `PATCH .../client-facts`, prefilled with the saved value), and **Suggestions** (`SuggestionsPanel` showing `Demo suggestions` scripted templates via `inboxSuggestionsOf` in strict `a → d` priority order without auto-sending).
- **`/admin/briefs/[id]`** (`staff-brief-review.tsx`, `brief-version-history.tsx`): wired directly to the real Briefs API (`src/lib/briefs-api.ts` — `GET /api/v1/organisations/{id}/briefs/{briefId}`, `GET .../briefs?campaignId=...`, `POST .../approve`). Shows all immutable brief fields, review timestamps, answered client change request, **Approve** (`internalOnly: true`) and **Send to client** (`staff_review → client_review`) on the latest version only (historical versions stay read-only and link to the current version), plus **Brief version history** ordered newest first (`Latest` vs `Viewing` badges and read-only **Inspect version** links). Renders `PageNotFound` for unknown or non-UUID ids.
- **`/admin/planner`** (`budget-planner.tsx`): wired to `GET /api/v1/planner-queue` (`src/lib/plans-api.ts`), rendering oldest-first queued campaigns with pagination, empty state (`"No campaigns waiting"`), and row links into `/admin/campaign?organisation=...&campaign=...&step=budget`.
- **`/admin/clients`** (`client-list.tsx`) and **`/admin/clients/[id]`** (`client-detail.tsx`, `client-facts-tab.tsx`, `knowledge-facts-tab.tsx`): wired to the real Tenancy, Campaigns, Conversations, Client Facts, and Knowledge Facts REST APIs (`GET /api/v1/organisations`, `GET /api/v1/organisations/{id}`, `GET /api/v1/organisations/{id}/campaigns`, `GET /api/v1/organisations/{id}/client-facts`, `GET/POST/PATCH/DELETE /api/v1/organisations/{id}/knowledge-facts`) via `src/lib/organisations-api.ts` and `src/lib/admin-facts-api.ts`. Every admin sees all client organisations, with `Overview`, read-only `Client facts` (45 fields with **Ask in chat** deep links), and interactive `Knowledge base` CRUD tabs, loading, empty, search, error/retry, and `PageNotFound` states on invalid/404 IDs.
- **`/admin/staff`** (admins only, Q2): the real platform administrator roster (`staff-list.tsx`) from `GET /api/v1/platform/admins` (`src/lib/platform-admins-api.ts`), **Open inbox**, and the **Staff invites** panel (`StaffInvites`) to create, copy, list, and revoke single-use invite links. **`/invite/[token]`** is the public accept page (sends signed-out visitors to `/sign-in?next=...`, then back to accept).

- **`/admin/studio`** (`creative-studio.tsx`): read-only paginated cross-client overview backed by `GET /api/v1/creative-queue` (`fetchCreativeQueue` in `src/lib/creatives-api.ts`). Each row shows organisation + campaign name and opens `/admin/campaign?...&step=creatives` (no approve, edit, or regenerate actions on this overview).
- **`/admin/publishing`** (`publishing-queue.tsx`): read-only paginated cross-client overview backed by `GET /api/v1/publishing-queue` (`listPublishingQueueApi` in `src/lib/publishing-api.ts`), listing both campaigns ready to publish (with missing prerequisites) and live/paused/ended campaigns. Each row opens `/admin/campaign?...&step=live`.
- **`/admin/campaign`** (`campaign-hierarchy-directory.tsx`, `admin-campaign-workspace.tsx`, `admin-campaign-brief-step.tsx`, `admin-campaign-budget-step.tsx`, `admin-campaign-creatives-step.tsx`, `api-creative-board.tsx`): wired to the real REST API via `src/lib/admin-campaigns-api.ts`, `src/lib/briefs-api.ts`, `src/lib/plans-api.ts`, and `src/lib/creatives-api.ts` (`GET /api/v1/organisations`, `GET /api/v1/organisations/{id}/campaigns`, single-record `GET`s, `GET/POST .../briefs`, `POST .../briefs/{briefId}/approve`, `GET/POST .../plans`, `POST .../plans/{planId}/approve`, `GET/POST/PATCH .../creative-sets*`, and `/creative-board*`). The directory lists campaigns across every organisation visible to the signed-in admin/staff user with client, stage, and search filters, empty state, and error/retry. Opening `?organisation=<uuid>&campaign=<uuid>` renders the four-step workspace (**Brief**, **Budget**, **Creatives**, **Live**, D18) landed on `campaign.step`: **Brief** runs the real briefs API and, when a required client fact is missing, lists the missing facts with a link to the client's conversation in the Inbox (or a text when the client has no conversation yet); **Budget** runs the real budget plans API (`AdminCampaignBudgetStep`: generate when brief is approved or disabled with reason otherwise, internal sign-off, send to client, read-only `client_review`/`changes_requested`/`approved`, client comment & immutable version history with `&plan=<id>`); **Creatives** runs the real creative board and versioned creative sets, gating **Generate creatives** behind an approved budget plan (`campaign.stage` >= `'creatives'`, disabled with reason otherwise, and handling `409` cleanly); **Live** (`AdminCampaignLiveStep` and `ClientCampaignLiveStep` via `src/lib/publishing-api.ts`) handles the readiness checklist (brief, budget, creatives approved, Meta connected), publish gating, Pause/Resume/End (End with confirmation; owners can Pause/Resume), manual results entry (BDT → integer poisha) with Edit and Delete for each recorded period (staff only, `CampaignResultsForm` is shared by entry and edit), metrics snapshots (newest first, safe CTR/CPC), D14 insights split, and an honest empty state for post analytics. `?organisation=<uuid>` alone opens the directory filtered to that client.

### Access in the browser

Authentication uses Better Auth (`/api/auth/*`, `src/lib/auth-client.ts`) and `SessionProvider` (`src/components/session-provider.tsx`), which reads `GET /api/v1/access-context` (and removes what the old demo left in browser storage, `src/lib/old-demo-storage.ts`):

- `RoleGuard` (in each group's layout): `/app/*` needs a client (`principalType: 'user'`), `/admin/*` a platform admin (`principalType: 'admin'`); signed-out visitors go to `/sign-in`, and authenticated users in the wrong area see an access-refused state with a link back to their home. When `principalType === 'admin'` and `mfaRequired` is `true`, `RoleGuard` renders `MfaSetupGate` (`src/components/shell/mfa-setup-gate.tsx`) to require TOTP enrollment before showing admin features. `/admin/staff` has its own `RoleGuard` for `super_admin` only (Q2), which shows "This page is for admins" to a `platform_admin`.
- A record of another organisation, or an unknown id, shows "Page not found" inside the shell
  (`PageNotFound`; Next's `notFound()` is documented for Server Components only).
- `RoleGuard` shows `LoadingState` until the session is known (`loading` on the server and during hydration), so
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
- Import app code through the `@/` alias (`@/lib/briefs-api` means `src/lib/briefs-api`), set in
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

- **Real API, no demo data, no external calls.** Screens call the mounted same-origin Hono API
  (`/api/*`) through `src/lib/<area>-api.ts`. Never call external LLM or Meta endpoints. No fixtures
  or mock layer: `pnpm lint:arch` rejects any import from, and any file in, a `mocks` or `fixtures`
  folder or `src/lib/data`. It also allows `@alias/api` only in `src/app/api/**`, and rejects server
  libraries anywhere else in `apps/web` and Node's file, process and network built-ins in `src/`.
  Config files (`next.config.ts`, `playwright.config.ts`) may use Node.
- Server Components by default; `'use client'` only where interaction needs it.
- Every interactive element is keyboard-reachable, has an accessible name and a visible focus
  state. Layouts leave room for longer text (Bangla later).
- Every user-facing string comes from `messages/en.json`. No hard-coded colours, font sizes,
  shadows or strings in pages and components; use the tokens (`docs/design-system.md`).
  `test/hard-coded-values.test.ts` enforces the design-value part.

## Tests

Vitest unit tests: `pnpm --filter @alias/web test:unit`. Tests of `src/lib` sit next to the file.
Tests that read files live in `test/` (outside `src/`, which may not use `fs`):
`public-images.test.ts` checks the few SVGs in `public/demo/`, `contrast.test.ts` the WCAG contrast
of the text, focus-ring and input-outline pairs in both themes, `hard-coded-values.test.ts` rejects
design values written into `src/app` and `src/components`, and `components.test.tsx` renders
components to HTML with `react-dom/server`.

Playwright tests live in `e2e/`, in happy / edge / error sections, and run on a production build.
`support.ts` holds the shared helpers: `startAs(page, persona?)` signs in one of the accounts that
`global-setup.ts` seeds (or signs out). A spec that needs an organisation or a campaign creates its
own through the API, or answers single endpoints with `page.route` for states that are hard to reach.
**`journey.spec.ts` is the whole-workflow test** against the real API and local PostgreSQL: three
isolated browser contexts (client, staff, and a second isolated client), from `/sign-up` to results,
reload persistence and cross-tenant isolation. Keep it without `page.route` and under about two
minutes. The other specs are named after the screen they cover (`admin-*`, `client-*`,
`campaign-live-step`, …), with 375px and axe in both themes.
`routes.spec.ts` walks every route once as the
persona who should see it, then the guards (signed out on every route, the wrong role once per
shell, "no access", unknown ids and routes). `shells.spec.ts` covers the navigation and the
current page, the workspace switcher, sign-out, 375px and the Sheets, hydration warnings and axe on
both shells. `sign-in.spec.ts` covers real Better Auth sign-in, inline
errors, and axe on `/sign-in` and the 404 page. `smoke.spec.ts` (the landing page
and 404), `header.spec.ts` (the slim header's wordmark and Sign in links, working without
JavaScript), `theme.spec.ts` (the toggle, system default,
persistence, no flash, keyboard),
`components.spec.ts` (keyboard, focus, toasts, chat alignment and time zone, 375px for the new
components) and `design.spec.ts` (`/design`, 375px width, the `৳` font through Chromium's DevTools protocol,
console errors in the production build, external requests and axe WCAG 2.2 AA scans in both
themes, also with a Dialog and a Sheet open). React's development-only warnings don't show in a production build, so check the
console under `pnpm dev` by hand when you change the theme setup.
`pnpm test:e2e` builds the app (through Turborepo) and runs them against `next start` on port 3100,
so they do not clash with `pnpm dev` on 3000. CI runs them with **two workers**
(`workers: process.env.CI ? 2 : 1`): files are spread over the workers, tests in one file still
run in order, and every spec creates its own data, so none depends on another. Locally it
stays one worker. If CI starts to flake, go back to one worker and say why here. Install the browser once with
`pnpm --filter @alias/web exec playwright install chromium`.

## Why

A production build in the smoke tests catches what `next dev` hides (static rendering, build-time
type errors). Port 3100 and starting Next directly (not through `pnpm exec`) follow the main Alias
repo, where `pnpm exec` left an orphaned server that hung CI.

### Creative image uploads

- `src/lib/creatives-api.ts` exports `uploadCreativeMedia(organisationId, file, onProgress?)` (`XMLHttpRequest` multipart upload to `POST /api/v1/organisations/{id}/media` with byte progress).
- `src/app/(admin)/admin/campaign/_components/creative-image-upload.tsx` is the reusable upload control (client-side type & 4 MiB checks, progress bar, preview, optional alt text input, inline error + `Retry`). It is wired into `EditApiCreativeDialog` (`admin-campaign-creatives-step.tsx`) and `api-creative-board.tsx`.
