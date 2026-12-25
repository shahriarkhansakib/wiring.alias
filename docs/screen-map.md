# Screen and flow map

Every screen of the prototype: who sees it, what is on it, its one primary action, how users move
between screens, and what the **walking skeleton** builds now versus what the **team** builds
later. The skeleton issues (A–D) and the team's issues are written from this document. Agreed in
[#8](https://github.com/shahriarkhansakib/wiring.alias/issues/8).

Read [`README.md`](../README.md) (MVP scope and the journey) and the root
[`AGENTS.md`](../AGENTS.md) (product rules) first. Components are the ones catalogued in
[`design-system.md`](design-system.md).

## Contents

1. [Legend](#legend)
2. [Decisions](#decisions)
3. [Screens](#screens): [marketing](#marketing-public), [client area](#client-area),
   [admin panel](#admin-panel), [everywhere](#everywhere)
4. [Journey flow](#journey-flow)
5. [Navigation](#navigation)
6. [Contracts the skeleton needs](#contracts-the-skeleton-needs)
7. [Demo personas and data story](#demo-personas-and-data-story)
8. [Skeleton issues A–D](#skeleton-issues-ad)
9. [Open questions](#open-questions)

## Legend

| Term                   | Meaning                                                                                                                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **MVP**                | Built: Bangladesh, English, Meta only, images and posts only, chat on the website, Instagram, Messenger and WhatsApp, BDT.                                                           |
| **Coming later**       | Outside the MVP. Never a screen; at most a disabled control labelled "Coming later". The full list is at the end of this legend.                                                     |
| **Skeleton now**       | Built by skeleton issues A–D: the screen's main content and its **one primary action**, with the happy path working, plus loading, empty and error states.                           |
| **Later**              | Built by the team, one issue per bullet. Each bullet is written to become an issue title almost as it is.                                                                            |
| **Primary action**     | The one amber `Button` on the view. A screen that walks one item through steps (the planner, the studio, the intake chat) shows one primary action **per state**, never two at once. |
| **Secondary action**   | Any other button: `outline`, `secondary` or `ghost` style, never amber.                                                                                                              |
| **New (A/B/C/D)**      | A component that is not in the design-system catalogue yet; the named skeleton issue builds it and adds it to `/design`.                                                             |
| `decided` / `proposed` | A product decision Sakib has settled / a default still waiting for his answer.                                                                                                       |

**Coming later (outside the MVP):** Google and TikTok ads, video and reels, other chat channels,
Bangla and other languages, other countries and GDPR screens, other currencies, plans and
billing. No screen in this map is for any of them.

## Decisions

Settled in the [plan review on #8](https://github.com/shahriarkhansakib/wiring.alias/issues/8).
Skeleton issues cite them by number.

| #   | Decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Status                                                                                                                                                           |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Every persona, business and staff member is invented. None of the team's names appear in this doc or the fixtures.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `decided`                                                                                                                                                        |
| D2  | Three fictional client organisations: (a) the story business, (b) a second organisation of the same owner (shows the workspace switcher), (c) a client not assigned to the operator (shows "operator sees only assigned clients").                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | `decided`                                                                                                                                                        |
| D3  | A **`Run`** is one cycle: brief → budget plan → creative set → campaign → insights. The singular client routes (`/app/brief`, `/app/plan`, `/app/creatives`) show the **current run**. They become `/app/runs/[id]/…` later; the data model already supports it.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `decided`                                                                                                                                                        |
| D4  | No `/admin/briefs` list in the skeleton. A brief is reached from the dashboard, the inbox side panel and the client detail. The list is _Later_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | `decided`                                                                                                                                                        |
| D5  | On read-only screens the primary action is a link to the natural next step (each one is named in its screen block).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `decided`                                                                                                                                                        |
| D6  | The client can **Request changes (with a comment) → new version** in the skeleton, on the **brief only**, so the whole loop works end to end. Plan and creatives are approve-only in the skeleton; their request-changes flows are _Later_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | `decided`                                                                                                                                                        |
| D7  | After the email step, the `/chat` conversation continues as `/app/chat`. A signed-in persona who opens `/chat` is sent to `/app/chat`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | `decided`                                                                                                                                                        |
| D8  | `draft → staff_review` happens automatically when a draft is finished. Nobody presses "Submit".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `decided`                                                                                                                                                        |
| D9  | The client is asked to **Connect Meta** on Home once the creatives are approved; it is always available in settings. Publishing is blocked until it is connected.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | `decided`                                                                                                                                                        |
| D10 | The demo toolbar is on every page, collapsible, labelled **Demo** in a muted style so it never looks like the product, and it pushes the page down (never covers content) at 375px.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          | `decided`                                                                                                                                                        |
| D11 | Pricing: three tiers, each labelled "Placeholder", under a "Free during early access" banner. No buy buttons; the only call to action is "Start a free chat".                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `decided`                                                                                                                                                        |
| D12 | No admin settings screen in the skeleton; it is _Later_.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | `decided`                                                                                                                                                        |
| D13 | The client's `Stepper`: Chat → Brief → Budget plan → Creatives → Connect Meta → Live → Results.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `decided`                                                                                                                                                        |
| D14 | The client sees the insights **summary**; the next-run recommendations stay in the admin panel.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | `decided`                                                                                                                                                        |
| D15 | _Superseded by D17._ Originally: both areas share one top-bar + horizontal tab shell (`max-w-5xl` client, `max-w-6xl` admin): inline tabs from `md` (768px, scrollable sideways on tablets), `NavSheet` below `md`. Queue pages (`Inbox`, `Planner`, `Studio`, `Publishing`) keep their own left list column (`lg+`), with no second global sidebar.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | `superseded`                                                                                                                                                     |
| D16 | The client top bar has four items (**Home**, **Chat**, **Campaign**, **Settings**). Campaign routes (`/app/campaigns` and `[id]`, `/app/brief`, `/app/plan`, `/app/creatives`, `/app/history`) show a **Campaign sections** nav (left sidebar from `md`, horizontal strip below `md`, grouped under Campaign in `NavSheet`). A movable floating chat button opens a mini chat on every client page except `/app/chat`.                                                                                                                                                                                                                                                                                                                                                                                                                       | `decided` (the top bar is replaced by the sidebar, D17; the separate Brief, Plan and Creatives routes are now one stage workspace at `/app/campaigns/[id]`, D18) |
| D17 | Both areas share one shell: a persistent, collapsible, resizable **left sidebar** from `md` (768px) with the wordmark, the workspace switcher (client only), grouped vertical navigation and the persona menu pinned at the bottom; below `md`, a compact header with `NavSheet`. **Admin** groups: _Navigation_ (Dashboard, Inbox, Clients), _Marketing_ (Campaign, Planner, Studio, Publishing), _Team_ (Staff, admins only, Q2). **Client**: Home, Chat, Campaign (its stage pages nested under it), Settings. The Inbox opens full-page, without the sidebar, with a "Return to dashboard" link. Replaces D15.                                                                                                                                                                                                                           | `decided`                                                                                                                                                        |
| D18 | **The campaign is the unit of work.** The admin/operator area and the client area both have a **campaign list**. Each campaign (today's `Run`, D3) has an ordered set of **stages** (milestones), and each stage's configuration and work happen on that stage's own page, so the stage pages are the main operating centre. The other sidebar pages (Dashboard, Inbox, Clients, Planner, Studio, Publishing, Staff) are **overviews** of the tasks and projects across the whole company. **Current stage list (Dec 2026):** both client (`/app/campaigns/[id]`) and staff (`/admin/campaign`) views use the four steps **Brief, Budget, Creatives, Live**, mapped from the seven `RunStage` values in one shared helper (`packages/contracts/src/run.ts`). The client and staff views may still diverge later once B3+ step content lands. | `decided`                                                                                                                                                        |
| D19 | **The MVP widens its chat channels.** The Inbox handles four channels: the website, Instagram, Messenger and WhatsApp (the contracts and the demo data already carry them). Ads and publishing stay Meta only (Facebook and Instagram), images and posts only. Post analytics and client facts are in the MVP. Everything else in the MVP table is unchanged.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                | `decided`                                                                                                                                                        |

## Screens

Every block names the contracts it reads (see [Contracts](#contracts-the-skeleton-needs)) and the
skeleton issue that builds it. Every screen also shows `LoadingState` while data loads,
`EmptyState` when there is nothing yet, and `ErrorState` with retry when loading fails; those are
not repeated below.

### Marketing (public)

Route group `(marketing)`. No sign-in needed. Mobile-first.

#### `/`: Landing

| Who sees it | Primary action                  |
| ----------- | ------------------------------- |
| Anyone      | **Start a free chat** → `/chat` |

- **Main content:** hero for Bangladeshi businesses that run Meta ads; "How it works" in six steps
  (chat → brief → plan → creatives → publish → results); pricing (D11); a "Sign in" link.
- **Components:** `Button`, `Card`, `Badge` ("Placeholder"), `Money`, `Separator`.
- **Reads:** nothing (static, all text in `messages/en.json`).
- **Skeleton now (B):** hero, How it works, pricing, the CTA. No testimonials or reviews, ever.
- **Later:** FAQ section; footer with About, Privacy and Terms pages; the privacy page the chat's
  privacy note links to.

#### `/chat`: Free intake chat (no account)

| Who sees it                                                | Primary action                                                         |
| ---------------------------------------------------------- | ---------------------------------------------------------------------- |
| A visitor (a signed-in persona is sent to `/app/chat`, D7) | Per state: **pick a quick reply**, then **Continue** on the email step |

- **Main content:** the scripted conversation with Alias; quick replies under the AI's question;
  `TypingIndicator` while Alias "types"; when the brief is ready, an email field with a short
  privacy note.
- **Components:** `ChatBubble` (`viewer="client"`), `TypingIndicator`, `Button` (quick replies as
  `outline`, Continue as primary), `Input`, `Label`, chat composer (`Textarea` + `Button`, **new
  (A)**).
- **Reads:** `Conversation`, `Message`. **Writes:** messages (a visitor's conversation has no
  organisation yet). At the email step, once the organisation is known: the account, then the
  `Run` and its `Brief` v1 (D8: straight to `staff_review`).
- **Skeleton now (B):** the scripted happy path with quick replies only; the email step; any email
  signs the visitor in as the demo client owner (see [personas](#demo-personas-and-data-story)),
  the conversation joins Kanchan Bake House, and the page goes to `/app/chat` (D7). This differs
  from `/sign-in` on purpose: here the visitor is creating an account, so every email is accepted.
- **Later:** canned answers to free text; resuming a conversation after a reload; validation
  message for a malformed email. (Internal staff takeover/handoff `system` messages are shown only
  in the staff inbox, never to clients.)

#### `/sign-in`: Real sign-in (Better Auth)

| Who sees it | Primary action |
| ----------- | -------------- |
| Anyone      | **Sign in**    |

- **Main content:** email and password form (with optional Google OAuth), TOTP 2FA verification
  step when required, `?next=` redirect support, and a link to `/sign-up`. Clients land on `/app`,
  platform admins on `/admin`.
- **Components:** `Input`, `Label`, `Button`, `Card`.
- **Calls:** Better Auth (`/api/auth/*`) and `GET /api/v1/access-context`.
- **Built in B1:** real authentication, no persona picker or fake sign-in.

#### `/sign-up`: Account registration (Better Auth)

| Who sees it | Primary action     |
| ----------- | ------------------ |
| Anyone      | **Create account** |

- **Main content:** name, email, and password registration form, plus a link to `/sign-in`.
  Email verification is off at launch (`AUTH_REQUIRE_EMAIL_VERIFICATION=false`), so sign-up creates
  the session immediately.

#### `/invite/[token]`: Staff invite acceptance

| Who sees it | Primary action    |
| ----------- | ----------------- |
| Anyone      | **Accept invite** |

- **Main content:** validates and accepts a single-use `platform_admin` invite link created on
  `/admin/staff`. Signed-out visitors are sent to `/sign-in?next=/invite/<token>` and returned here
  after signing in.

### Client area

Route group `(client)` under `/app`. Mobile-first: a header with the workspace switcher and four
top-level tabs (Home, Chat, Campaign, Settings), grouped in a `Sheet` below `md` (D16). Campaign
routes show a **Campaign sections** nav (left sidebar from `md`, horizontal strip below `md`). A
movable floating chat button opens a mini chat on every client page except `/app/chat`. Every
screen shows the **current run** (D3) of the selected organisation. A client persona sees only
organisations they belong to.

**Waiting state (Q1), the same on the brief, plan and creatives screens:** while the current
version is not yet in `client_review` (`draft`, `staff_review`), the screen shows an `EmptyState`,
"The Alias team is preparing this", and never the unapproved draft. When an earlier version exists
(brief v1 while v2 is in `staff_review`), it stays readable, read-only, below the `EmptyState`.

Shell components: client sidebar and mobile header (`AppShell`, `NavSheet`, `DropdownMenu`, `Avatar`, D17), and the API-backed `WorkspaceSwitcher` (`DropdownMenu` listing the signed-in user's real organisations from `GET /api/v1/organisations` with **Create workspace** up to `MAX_ORGANISATIONS_PER_USER = 5`, then a clear limit message).

#### `/app`: Home

| Who sees it    | Primary action                                                                            |
| -------------- | ----------------------------------------------------------------------------------------- |
| Client members | **Create workspace** (when 0 workspaces) or **Create / Open campaign** → `/app/campaigns` |

- **Main content:** When the signed-in client has no organisations yet, renders a blank onboarding empty state with a workspace name field (`POST /api/v1/organisations`). Once a workspace exists, shows the selected workspace's name, KPI summary, 4-step workflow overview (**Brief**, **Budget**, **Creatives**, **Live**), and recent campaigns from `GET /api/v1/organisations/{id}/campaigns` (with clean empty states and zero demo content). Visiting `?org=<id>` for an organisation the client does not belong to renders `PageNotFound`.
- **Components:** `Card`, `Input`, `Button`, `Badge`, `EmptyState`, `ErrorState`, `LoadingState`.
- **Reads / Writes:** `GET/POST /api/v1/organisations`, `GET /api/v1/organisations/{id}/campaigns`.

#### `/app/chat`: Conversation with Alias

| Who sees it    | Primary action |
| -------------- | -------------- |
| Client members | **Send**       |

- **Main content:** the organisation's conversation (the intake chat continues here, D7); the
  composer.
- **Components:** `ChatBubble` (`viewer="client"`), `TypingIndicator`, chat composer (from A).
- **Reads:** `Conversation`, `Message`.
- **Skeleton now (B):** read the conversation, send a message. While the conversation is
  `ai_handling`, Alias answers with one canned reply; once staff have taken over, the AI stays
  silent and staff replies (sent from the inbox) appear here.
- **Later:** a live indicator of who is answering (AI or staff member); canned answers by
  keyword; quick replies after the intake is over; unread marker; a signed-in client starts a
  conversation (an organisation with none shows an empty state, decided on #11).

#### `/app/brief`: Brief review

| Who sees it    | Primary action | Secondary action                     |
| -------------- | -------------- | ------------------------------------ |
| Client members | **Approve**    | **Request changes** (with a comment) |

- **Main content:** the brief's fields; `ApprovalStatusBadge`; the version line ("Version 2 ·
  Version 1: changes requested") with older versions readable, read-only. Before staff have
  approved, the [waiting state](#client-area).
- **Components:** `Card`, `ApprovalStatusBadge`, `Money` (budget), `Button`, `Dialog` (confirm
  Approve; Request changes with a `Textarea` comment), `Toaster`.
- **Reads:** `Run`, `Brief` (all versions), `ApprovalRecord`.
- **Skeleton now (B):** Approve (confirm `Dialog`, toast) → `approved`. Request changes (D6):
  comment required → `changes_requested`; the scripted AI writes version 2 (the fixture's v2,
  whatever the comment says; the comment is stored and shown) → `draft` → `staff_review` (D8).
  The old version stays readable.
- **Later:** a side-by-side diff between versions; editing the comment after sending it.

#### `/app/plan`: Budget plan review

| Who sees it    | Primary action |
| -------------- | -------------- |
| Client members | **Approve**    |

- **Main content:** total budget and duration, the split by placement (`Money`), expected results
  as a range, the research summary; status badge. Before `client_review`, the
  [waiting state](#client-area).
- **Components:** `Card`, `Money`, `Table` (the split), `ApprovalStatusBadge`, `Dialog`,
  `Toaster`.
- **Reads:** `Run`, `BudgetPlan`, `ResearchSummary`.
- **Skeleton now (B):** read the plan, Approve (confirm `Dialog`) → `approved`.
- **Later:** Request changes with a comment → new version (as on the brief); version history; a
  chart of the split.

#### `/app/creatives`: Creatives review

| Who sees it    | Primary action  |
| -------------- | --------------- |
| Client members | **Approve all** |

- **Main content:** a grid of the run's creatives, each an image with its copy (primary text,
  headline, call to action), shown in a Feed or Story frame; status badge for the set. Before
  `client_review`, the [waiting state](#client-area).
- **Components:** creative preview (**new (A)**, `Card` with a Feed / Story frame),
  `ApprovalStatusBadge`, `Dialog`, `Toaster`.
- **Reads:** `Run`, `CreativeSet`, `Creative`.
- **Skeleton now (B):** the grid and Approve all → the set is `approved`; Home then asks to
  Connect Meta (D9).
- **Later:** approve or comment on one creative; Request changes → new version of the set;
  version history; a full-size preview.

#### `/app/campaigns` and `/app/campaigns/[id]`: Campaigns

| Who sees it    | Primary action                                                                                                  |
| -------------- | --------------------------------------------------------------------------------------------------------------- |
| Client members | List: **New campaign** (creates a blank campaign at step Brief) and **open a campaign**. Detail: step switching |

- **Main content (`/app/campaigns`):** API-backed list of campaigns for the active organisation (`GET /api/v1/organisations` + `GET /api/v1/organisations/{id}/campaigns`), workspace switcher when the client belongs to multiple organisations, search + 4-step filter (`Brief`, `Budget`, `Creatives`, `Live`), empty state with **New campaign** (and **Create workspace** when the client has no organisations yet), and create campaign dialog (`POST /api/v1/organisations/{id}/campaigns`).
- **Main content (`/app/campaigns/[id]`):** API-backed four-step workspace (**Brief**, **Budget**, **Creatives**, **Live**) with the current step derived from `campaign.step` (`mapRunStageToStep(campaign.stage)`). A brand-new campaign shows clean empty / "waiting for Alias" states on every step (no demo content). Opening another organisation's or unknown campaign shows `PageNotFound`.
- **Components:** `Table`, `Dialog`, `Select`, `Input`, `Badge`, `Stepper` (4 steps), `EmptyState`, `ErrorState` with retry, `LoadingState`.
- **Reads / Writes:** `Organisation`, `CampaignDto` via `/api/v1/organisations` and `/api/v1/organisations/{id}/campaigns`.
- **Real backend now (B2.6):** list, workspace switching, create campaign, and the 4-step workspace with empty/waiting step panels; step contents (briefs, budget plans, creatives, live metrics & insights) migrate to the API in B3.

#### `/app/history`: Knowledge base and history

| Who sees it    | Primary action                          |
| -------------- | --------------------------------------- |
| Client members | **Start a new chat** → `/app/chat` (D5) |

- **Main content:** the facts Alias knows about the business (read-only, each with where it was
  learned); past runs with their campaign.
- **Components:** `Card`, `Badge` (source), `Separator`, `EmptyState`.
- **Reads:** `KnowledgeFact`, `Run`, `Campaign`.
- **Skeleton now (B):** both lists, read-only.
- **Later:** edit or remove a fact; open a past run's brief, plan and creatives.

#### `/app/settings`: Settings

| Who sees it    | Primary action   |
| -------------- | ---------------- |
| Client members | **Connect Meta** |

- **Main content:** the Meta connection (not connected / connected ad account and Page); the
  profile (name, email), read-only.
- **Components:** `Card`, `Button`, `Dialog` (the simulated Meta consent step), `Badge`,
  `Toaster`, `Avatar`.
- **Reads:** `MetaConnection`, `Persona`, `ClientOrganisation`.
- **Skeleton now (B):** Connect Meta → a simulated consent `Dialog` ("Alias will manage ads on
  your ad account") → pick the one fake ad account → connected, with account and Page name.
- **Later:** members and invitations; organisation details; disconnect Meta; edit the profile.

### Admin panel

Route group `(admin)` under `/admin`. Desktop-first content inside the shared left-sidebar shell (D17: sidebar from `md`, `NavSheet` below `md`). **Admins** see every
client; **operators** see only the clients assigned to them. Opening a client the operator is not
assigned to shows an `EmptyState` ("You don't have access to this client").

Shell components: shared left-sidebar shell (`AppShell`, **new (A)**, D17).

#### `/admin`: Dashboard

| Who sees it       | Primary action |
| ----------------- | -------------- |
| Operators, admins | **Open inbox** |

- **Main content:** counts of what waits for staff right now, each with a card that lists the first
  five: chats waiting for staff (taken over, and the client wrote last), briefs to generate or
  review, plans to generate or review, creatives to generate or review, campaigns ready to publish.
  Work that is with the client is not counted.
- **Components:** `Card`, `Badge`, `Button` (as a link).
- **Reads:** `Conversation`, `Brief`, `BudgetPlan`, `CreativeSet`, `Run`, `MetaConnection`.
- **Skeleton now (C):** the five counts (scoped to the persona's clients), each linking to where
  the work is.
- **Later:** charts (runs per stage, time to approval); a "my clients" filter for admins.

#### `/admin/inbox`: Operator inbox

| Who sees it       | Primary action                                                       |
| ----------------- | -------------------------------------------------------------------- |
| Operators, admins | Per state: **Take over** (the `Switch`), then **Send** (staff reply) |

- **Main content:** conversation list with each one's state (AI handling / staff handling /
  waiting for staff); the selected conversation; the takeover `Switch` ("AI is answering" ⇄ "You
  are answering"); the staff composer, enabled once staff have taken over; a side panel with the
  client and the draft brief (link to `/admin/briefs/[id]`).
- **Components:** `ChatBubble` (`viewer="staff"`), `TypingIndicator`, `Switch`, `Label`, chat
  composer (from A), `Badge`, `Avatar`, `Card`.
- **Reads:** `Conversation`, `Message`, `ClientOrganisation`, `Brief`.
- **Skeleton now (C):** the list, one conversation, take over and hand back with the `Switch`
  (each adds a `system` message), send a staff message.
- **Later:** filters (state, client); assign a conversation to a staff member; hand back to the AI
  with a note; supervising live while the AI types.

#### `/admin/clients` and `/admin/clients/[id]`: Clients

| Who sees it | Primary action                                                         |
| ----------- | ---------------------------------------------------------------------- |
| Admins      | List: **open a client**. Detail: **Open campaign** → `/admin/campaign` |

- **Main content:** Wired to the real Tenancy and Campaigns REST APIs (`GET /api/v1/organisations`, `GET /api/v1/organisations/{id}`, `GET /api/v1/organisations/{id}/campaigns`). Every admin sees all client organisations (no operator role or staff assignments for now). `/admin/clients` renders a searchable `Table` of real client workspaces (or an `EmptyState` when there are none). `/admin/clients/[id]` renders the workspace profile and its campaigns (or `PageNotFound` for unknown / non-UUID IDs and `ErrorState` with retry on failure).
- **Components:** `Table`, `Input`, `Badge`, `Avatar`, `Card`, `EmptyState`, `ErrorState`, `LoadingState`.
- **Reads:** `Organisation`, `CampaignDto`.

#### `/admin/briefs/[id]`: Brief (staff review)

| Who sees it       | Primary action               |
| ----------------- | ---------------------------- |
| Operators, admins | **Approve → send to client** |

- **Main content:** the brief's fields, version and status; the client's comment when this
  version answers a change request; link to the conversation.
- **Components:** `Card`, `ApprovalStatusBadge`, `Money`, `Dialog`, `Toaster`.
- **Reads:** `Brief` (all versions), `ApprovalRecord`, `Conversation`.
- **Skeleton now (C):** Approve → `client_review` (works for v1 and for v2 after the client's
  change request, D6).
- **Later:** edit fields before approving; request a revision from the AI (staff
  `changes_requested`); the `/admin/briefs` list (D4).

#### `/admin/planner`: AG-4 budget planner

| Who sees it       | Primary action (per state)                           |
| ----------------- | ---------------------------------------------------- |
| Operators, admins | **Generate plan**, then **Approve → send to client** |

- **Main content:** the approved briefs waiting for a plan; for the selected one, fake
  "generating…", then the plan (split, expected results) and the research summary.
- **Components:** `Table` or `Card` list, `Button` (`loading`), `LoadingState`, `Money`,
  `ApprovalStatusBadge`, `Dialog`, `Toaster`.
- **Reads:** `Brief`, `BudgetPlan`, `ResearchSummary`.
- **Skeleton now (C):** Generate plan (shared delay helper) → plan v1 `staff_review` (D8) →
  Approve → `client_review`.
- **Later:** regenerate; edit allocations before approving; request a revision.

#### `/admin/studio`: Creative studio

| Who sees it       | Primary action (per state)                                |
| ----------------- | --------------------------------------------------------- |
| Operators, admins | **Generate creatives**, then **Approve → send to client** |

- **Main content:** the approved plans waiting for creatives; for the selected one, fake
  "generating…", then the grid (images and copy, Feed and Story).
- **Components:** creative preview (from A), `Button` (`loading`), `LoadingState`,
  `ApprovalStatusBadge`, `Dialog`, `Toaster`.
- **Reads:** `BudgetPlan`, `CreativeSet`, `Creative`.
- **Skeleton now (D):** Generate creatives → set v1 `staff_review` → Approve → `client_review`.
- **Later:** regenerate one creative; edit the copy; request a revision.

#### `/admin/publishing`: Publishing queue

| Who sees it       | Primary action                             |
| ----------------- | ------------------------------------------ |
| Operators, admins | **Publish to Meta** (for the selected run) |

- **Main content:** runs whose creatives the client approved, each with the client's Meta
  connection; the selected run's details and the one **Publish to Meta** button (rows carry no
  buttons, as on the planner and studio). Not connected: a clear blocked state ("Waiting for the
  client to connect Meta"), no publish button.
- **Components:** a queue list (as on the planner and studio), `Badge`, `Button` (`loading`),
  `EmptyState`, `Toaster`.
- **Reads:** `Run`, `CreativeSet`, `MetaConnection`, `Campaign`.
- **Skeleton now (D):** Publish to Meta (fake delay) → a live `Campaign`, then a link to it.
- **Later:** schedule a start date; pause and resume a campaign.

#### `/admin/campaigns/[id]`: Campaign and insights

| Who sees it       | Primary action                               |
| ----------------- | -------------------------------------------- |
| Operators, admins | **Open client** → `/admin/clients/[id]` (D5) |

- **Main content:** the fake metrics; the insights agent's analysis and its next-run
  recommendations (staff-only, D14).
- **Components:** metric tile (from A), `Card`, `Money`, `Badge`.
- **Reads:** `Campaign`, `CampaignMetrics`, `Insight`.
- **Skeleton now (D):** metrics, analysis and recommendations, read-only.
- **Later:** "Use for next run" (starts run 2 from the recommendations); charts; an admin
  campaigns list.

#### `/admin/staff`: Staff

| Who sees it        | Primary action                       |
| ------------------ | ------------------------------------ |
| `super_admin` (Q2) | **Open inbox** → `/admin/inbox` (D5) |

- **Main content:** a read-only `Table` of staff (name, role, assigned clients) plus the **Staff
  invites** panel (`StaffInvites`) to create, copy, list, and revoke single-use `platform_admin`
  invite links (`/invite/[token]`). "Operator" and "Admin" are Alias staff roles.
- **Components:** `Table`, `Badge`, `Avatar`, `Button`, `Input`, `Card`.
- **Reads:** `Persona`, `ClientOrganisation`, and `/api/v1/platform/invites`.
- **Built:** staff list and real single-use staff invites.
- **Later:** assign clients; admin settings (D12).

### Everywhere

| Screen or part                 | Primary action                        | Skeleton now                                                                                                                                                                                                                                                                                                                                 | Later                             |
| ------------------------------ | ------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| **Demo toolbar** (**new (A)**) | None: a tool, not part of the product | (A) On every page, collapsible, labelled "Demo", muted (D10). Reset demo to a [checkpoint](#demo-checkpoints) (`Select`, default `start`, confirm `Dialog`, Q3), Design system link, `ThemeToggle`. (D) **Skip to results**: the 14 days of every live campaign pass and its results come in, so the journey reaches `results_in` by clicks. | Remember the last checkpoint used |
| `/design`                      | None: internal style guide            | Exists. Linked from the demo toolbar                                                                                                                                                                                                                                                                                                         | —                                 |
| 404 (`not-found`)              | **Go home**                           | (A) "Page not found" `EmptyState` and a link home (`/app`, `/admin` or `/`, by persona)                                                                                                                                                                                                                                                      | —                                 |
| Error page (`error`)           | **Try again**                         | (A) `ErrorState` with retry                                                                                                                                                                                                                                                                                                                  | —                                 |

## Journey flow

One run, across the three actors. Edge labels show the `ApprovalStatusSchema` value an output
moves to. Dotted edges are _Later_.

```mermaid
flowchart LR
  subgraph Client
    C1["Landing: Start a free chat"]
    C2["Intake chat"]
    C3["Gives email, account created"]
    C4["Reviews brief"]
    C5["Reviews budget plan"]
    C6["Reviews creatives"]
    C7["Connects Meta"]
    C8["Sees results and insights summary"]
  end
  subgraph AI["AI (simulated)"]
    A1["Asks questions, drafts the brief"]
    A2["Writes brief v2 from the comment"]
    A3["AG-4 planner: plan and research summary"]
    A4["Creative studio: images and copy"]
    A5["Insights agent: analysis and next-run ideas"]
  end
  subgraph Staff
    S1["Inbox: supervise, take over, hand back"]
    S2["Brief review"]
    S3["Planner: Generate plan"]
    S4["Planner: review plan"]
    S5["Studio: Generate creatives"]
    S6["Studio: review creatives"]
    S7["Publishing queue: Publish to Meta"]
    S8["Campaign and insights"]
  end

  C1 --> C2
  C2 <--> A1
  S1 -->|"take over / hand back"| C2
  A1 --> C3
  A1 -->|"brief v1: draft → staff_review"| S2
  S2 -->|"staff approve: client_review"| C4
  C4 -->|"request changes: changes_requested"| A2
  A2 -->|"brief v2: draft → staff_review"| S2
  C4 -->|"approve: approved"| S3
  S3 --> A3
  A3 -->|"plan: draft → staff_review"| S4
  S4 -->|"staff approve: client_review"| C5
  C5 -->|"approve: approved"| S5
  S5 --> A4
  A4 -->|"creatives: draft → staff_review"| S6
  S6 -->|"staff approve: client_review"| C6
  C6 -->|"approve: approved"| C7
  C7 -->|"Meta connected"| S7
  S7 -->|"campaign live, fake metrics"| A5
  A5 --> S8
  A5 -->|"insights summary"| C8
  S8 -.->|"Use for next run"| S3
```

The approval lifecycle is the same for the brief, the budget plan and the creative set. Every
version is its own record; `changes_requested` closes that version and the next one starts at
`draft`.

```mermaid
stateDiagram-v2
  [*] --> draft: AI or staff start a version
  draft --> staff_review: draft finished (automatic, D8)
  staff_review --> client_review: staff approve
  staff_review --> changes_requested: staff request changes (Later)
  client_review --> approved: client approves
  client_review --> changes_requested: client requests changes (brief only in the skeleton)
  changes_requested --> draft: next version starts
  approved --> [*]
```

## Navigation

### Marketing

```mermaid
flowchart LR
  landing["/ Landing"] -->|"Start a free chat"| chat["/chat Intake chat"]
  landing -->|"Sign in"| signin["/sign-in"]
  chat -->|"email step: Continue"| appchat["/app/chat"]
  signin -->|"client persona"| app["/app Home"]
  signin -->|"operator or admin"| admin["/admin Dashboard"]
```

### Client area

Solid edges are the top-bar and Campaign section navigation (header, sidebar/strip and `Sheet`);
dashed edges are primary actions and floating chat links.

```mermaid
flowchart LR
  home["/app Home"]
  chat["/app/chat"]
  campaigns["/app/campaigns (Campaign)"]
  brief["/app/brief"]
  plan["/app/plan"]
  creatives["/app/creatives"]
  campaign["/app/campaigns/[id]"]
  history["/app/history"]
  settings["/app/settings"]
  switcher["Workspace switcher"]
  float["Floating chat"]

  home --- chat
  home --- campaigns
  home --- settings
  campaigns --- brief
  campaigns --- plan
  campaigns --- creatives
  campaigns --- history
  switcher -->|"change organisation"| home
  float -.->|"Open full chat"| chat
  home -.->|"next action"| brief
  brief -.->|"Approve"| home
  plan -.->|"Approve"| home
  creatives -.->|"Approve all"| home
  home -.->|"Connect Meta"| settings
  campaigns -.->|"open a campaign"| campaign
  campaign -.->|"Chat with Alias about these results"| chat
  history -.->|"Start a new chat"| chat
```

### Admin panel

Solid edges are the sidebar navigation (sidebar and `Sheet`); dashed edges are primary actions and in-page links.

```mermaid
flowchart LR
  dash["/admin Dashboard"]
  inbox["/admin/inbox"]
  clients["/admin/clients"]
  client["/admin/clients/[id]"]
  brief["/admin/briefs/[id]"]
  planner["/admin/planner"]
  studio["/admin/studio"]
  publishing["/admin/publishing"]
  campaign["/admin/campaigns/[id]"]
  staff["/admin/staff (admins)"]

  dash --- inbox
  dash --- clients
  dash --- planner
  dash --- studio
  dash --- publishing
  dash --- staff
  dash -.->|"briefs to review"| brief
  inbox -.->|"side panel: draft brief"| brief
  clients -.->|"open a client"| client
  client -.->|"current brief"| brief
  client -.->|"Open conversation"| inbox
  client -.->|"campaign"| campaign
  publishing -.->|"after Publish to Meta"| campaign
  campaign -.->|"Open client"| client
  staff -.->|"Open inbox"| inbox
```

## Contracts the skeleton needs

Names and key fields only; skeleton A writes them as Zod schemas in `packages/contracts`. Ids are
strings. Times are ISO 8601 strings with an offset. Money is always `BdtAmount` (poisha). Existing
contracts: `BdtAmount`, `ApprovalStatus`, `MessageAuthor`.

| Contract             | Key fields                                                                                                                                                                                                                                                                                                                                                                                     |
| -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ClientOrganisation` | `id`, `name`, `city`, `industry`, `assignedStaffIds`                                                                                                                                                                                                                                                                                                                                           |
| `Persona` (user)     | `id`, `name`, `email`, `role` (`client` / `operator` / `admin`), `organisationIds` (clients: the organisations they belong to)                                                                                                                                                                                                                                                                 |
| `Run`                | `id`, `organisationId`, `number` (1, 2, …), `stage` (`intake` / `brief` / `plan` / `creatives` / `publishing` / `live` / `results`), `startedAt`. The current run is the latest. Created at the intake's email step, when the organisation is known. The `Stepper` (D13) shows `stage`, with "Connect Meta" as current when the stage is `publishing` and `MetaConnection` is `not_connected`. |
| `Conversation`       | `id`, `organisationId` (empty for a visitor until the email step), `runId`, `state` (`ai_handling` / `staff_handling` / `waiting_for_staff`), `assignedStaffId`                                                                                                                                                                                                                                |
| `Message`            | `id`, `conversationId`, `author` (`MessageAuthor`), `staffId` (when `staff`), `text`, `sentAt`, `quickReplies` (AI messages in the intake)                                                                                                                                                                                                                                                     |
| `ApprovalRecord`     | `by` (persona id), `side` (`staff` / `client`), `decision` (`approved` / `changes_requested`), `comment`, `at`. Embedded in every versioned output.                                                                                                                                                                                                                                            |
| `Brief`              | `id`, `runId`, `version`, `status` (`ApprovalStatus`), `approvals`, `businessName`, `offer`, `goal`, `audience` (area, age range, interests), `budget` (`BdtAmount`), `durationDays`, `keyMessage`, `tone`                                                                                                                                                                                     |
| `BudgetPlan`         | `id`, `runId`, `version`, `status`, `approvals`, `total` (`BdtAmount`), `durationDays`, `allocations` (placement, amount), `expectedResults` (messages, low–high), `researchSummary`                                                                                                                                                                                                           |
| `ResearchSummary`    | `points` (short findings), `competitorNotes`, `assumptions`. Part of `BudgetPlan`.                                                                                                                                                                                                                                                                                                             |
| `CreativeSet`        | `id`, `runId`, `version`, `status`, `approvals`, `creatives`                                                                                                                                                                                                                                                                                                                                   |
| `Creative`           | `id`, `placement` (`feed` / `story`), `imageSrc` (a local SVG, Q4), `imageAlt`, `primaryText`, `headline`, `callToAction`                                                                                                                                                                                                                                                                      |
| `Campaign`           | `id`, `runId`, `organisationId`, `name`, `status` (`live` / `paused` / `ended`), `publishedAt`, `budget`, `creativeSetId`                                                                                                                                                                                                                                                                      |
| `CampaignMetrics`    | `campaignId`, `from`, `to`, `spend` (`BdtAmount`), `impressions`, `clicks`, `messages`. CTR and CPC are derived for display, never stored.                                                                                                                                                                                                                                                     |
| `Insight`            | `id`, `campaignId`, `summary` (client-visible), `findings`, `recommendations` (staff-only, D14), `createdAt`                                                                                                                                                                                                                                                                                   |
| `KnowledgeFact`      | `id`, `organisationId`, `statement`, `source` (`chat` / `brief` / `campaign`), `learnedAt`                                                                                                                                                                                                                                                                                                     |
| `MetaConnection`     | `organisationId`, `status` (`not_connected` / `connected`), `adAccountName`, `adAccountId` (fake), `pageName`, `connectedAt`, `connectedBy`                                                                                                                                                                                                                                                    |

A versioned output (brief, plan, creative set) is one record **per version**: same `runId`,
`version` 1, 2, …; the highest is the current one, older ones are read-only.

## Demo personas and data story

All names, businesses and numbers are invented (D1). Creative images are simple SVG illustrations
made in the repo (Q4); no real brand's ads or logos.

### Demo personas (mocked business data until B2–B5)

Real sign-in uses Better Auth accounts (`/sign-in`, `/sign-up`). Until B2–B5 migrate business data
to PostgreSQL, `SessionProvider` bridges the authenticated session to these demo personas in the
mock store:

| Persona       | Role     | Sees                                                                                                                                                                                                          |
| ------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Farzana Akter | Client   | Owner of **Kanchan Bake House** and **Kanchan Catering** (workspace switcher, D2)                                                                                                                             |
| Tanvir Hasan  | Operator | Assigned to Kanchan Bake House, Kanchan Catering, Sreemangal Leaf Co., and Gazipur Green Nursery; **not** to Shapla Weaves, Padma Pottery House, Karnafuli Leatherworks, Banani Botanicals, or Uttara Fitwear |
| Nusrat Jahan  | Admin    | Every client (also assigned to Karnafuli Leatherworks and Banani Botanicals under **My clients**)                                                                                                             |

Other people in the mocked fixtures: Rashed Karim (Shapla Weaves), Tariq Mahmud (Padma Pottery House), Kamrul Islam (Sreemangal Leaf Co.), Nadia Chowdhury (Karnafuli Leatherworks), Samira Rahman (Banani Botanicals), Fahim Ahmed (Uttara Fitwear), and Mahmudul Hasan (Gazipur Green Nursery).

### Organisations

| Organisation                                    | Role in the demo                                                                                                                                                              |
| ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) **Kanchan Bake House**, Dhanmondi, Dhaka    | The story: a home bakery selling custom cakes and cookie boxes, taken from first chat to first results.                                                                       |
| (b) **Kanchan Catering**, Dhaka                 | Farzana's second organisation. One conversation `waiting_for_staff`, no brief, Meta not connected. Shows the switcher and empty states.                                       |
| (c) **Shapla Weaves**, Sylhet                   | Handloom sarees and scarves. Run 1 finished with a live campaign and insights; Meta connected; assigned to no operator, so only the admin sees it.                            |
| (d) **Padma Pottery House**, Rajshahi (#1)      | Handcrafted terracotta dinnerware and planters. Website intake in `ai_handling`, no run yet, partial facts, Meta not connected; unassigned.                                   |
| (e) **Sreemangal Leaf Co.**, Sreemangal (#2)    | Single-estate orthodox teas and herbal blends. Website `waiting_for_staff`, run 1 Brief v1 `staff_review`, Meta not connected; assigned to Tanvir.                            |
| (f) **Karnafuli Leatherworks**, Chattogram (#3) | Full-grain stitched leather bags and wallets. Website `staff_handling` (read by Nusrat), Brief v1 `changes_requested` + v2 `staff_review`; assigned to Nusrat.                |
| (g) **Banani Botanicals**, Banani, Dhaka (#4)   | Cold-pressed botanical skincare and hair oils. Instagram `ai_handling` (read by Nusrat), run 1 Brief v1 `client_review`, Meta not connected; assigned to Nusrat.              |
| (h) **Uttara Fitwear**, Uttara, Dhaka (#5)      | Breathable cotton activewear and loungewear. Instagram `waiting_for_staff`, run 1 Brief v1 `approved` + BudgetPlan v1 `staff_review`, Meta not connected; unassigned.         |
| (i) **Gazipur Green Nursery**, Gazipur (#6)     | Indoor foliage plants and ceramic planters. WhatsApp `staff_handling` (read by Tanvir), run 1 CreativeSet v1 `staff_review` (4 SVGs), Meta not connected; assigned to Tanvir. |

### The story of run 1 at Kanchan Bake House

1. Farzana opens the landing page and starts a free chat. Quick replies: what she sells (custom
   cakes), her goal (more orders through Facebook and Instagram messages), where she delivers
   (Dhanmondi, Mohammadpur, Lalmatia), her budget (৳30,000 for 14 days).
2. Alias says the brief is ready and asks for her email; the conversation continues in
   `/app/chat`. Brief v1 goes to `staff_review`.
3. Tanvir supervises in the inbox, approves the brief; Farzana sees it in `client_review`. She
   requests changes ("Add cookie boxes for Eid gifts"); brief v2 goes back through Tanvir; she
   approves v2.
4. Tanvir generates the plan: ৳30,000 total, Facebook Feed ৳15,000, Instagram Feed ৳9,000,
   Stories ৳6,000, expected 150–250 message conversations, a research summary (evening ordering
   peak, competitors' offers). Staff approve, Farzana approves.
5. Tanvir generates four creatives (two Feed, two Story) and approves them; Farzana approves all.
6. Home asks Farzana to connect Meta; she connects the fake "Kanchan Bake House Ads" account.
7. Tanvir publishes. The campaign shows: spend ৳28,450, 182,400 impressions, 3,720 clicks (CTR
   2.04%), CPC ৳7.65, 214 messages.
8. The insights agent: Stories brought messages at the lowest cost, most orders came between
   7 and 10 pm. Recommendation (staff-only): for the next run, Stories ৳12,000, Facebook Feed
   ৳11,000, Instagram Feed ৳7,000, ads shown in the evening only. Knowledge facts are added along the way (delivery area, best sellers,
   minimum order, peak hours).

### Demo checkpoints

Named states of the fixtures along the story. **Reset demo** in the demo toolbar restores
`start` by default, or any checkpoint picked in its `Select` (Q3). Each skeleton issue builds and
demos from its checkpoints, in the running app and in tests, so it does not wait for the issue
before it.

Checkpoints are **built by replaying the story through the data layer**, not written as separate
fixture files: the `start` fixtures plus one ordered list of data-layer actions (`approveBrief`,
`requestBriefChanges`, `generatePlan`, …), where each checkpoint is `start` followed by the first
_k_ actions. The checkpoints then cannot drift from the real actions, and a test that loads every
checkpoint exercises every action (Q3).

| Checkpoint                   | Kanchan Bake House (a) is at                                 |
| ---------------------------- | ------------------------------------------------------------ |
| `start`                      | No conversation yet (b and c as described above)             |
| `intake_in_progress`         | Conversation half-way, `ai_handling`                         |
| `brief_in_staff_review`      | Brief v1 `staff_review`                                      |
| `brief_in_client_review`     | Brief v1 `client_review`                                     |
| `brief_approved`             | Brief approved, no plan yet                                  |
| `plan_in_client_review`      | Plan v1 `client_review`                                      |
| `plan_approved`              | Plan approved, no creatives yet                              |
| `creatives_in_client_review` | Creative set v1 `client_review`                              |
| `creatives_approved`         | Creatives approved, Meta **not** connected                   |
| `meta_connected`             | Ready to publish                                             |
| `results_in`                 | Campaign live, metrics and insight in, knowledge facts added |

## Skeleton issues A–D

**The rule:** each skeleton issue builds only the _Skeleton now_ of its screens. Every _Later_
bullet becomes a team issue. A skeleton issue that needs something from another one's screens
stubs it with a link, not a copy.

| Issue                                          | Builds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Starts from                                                                                                                                                                                                                                                             |
| ---------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **A: shell, routes, demo toolbar, data**       | All contracts above; the `start` fixtures (validated in tests) and the checkpoints replayed from them (Q3); the creative SVG illustrations (Q4); the data-access layer with `localStorage` and Reset demo to a checkpoint; the shared delay helper; route groups with every route rendering its title; client and admin shells, workspace switcher; demo toolbar; the shared components chat composer, creative preview and metric tile (on `/design`); `/sign-in`; 404 and error pages | Nothing: it creates the checkpoints                                                                                                                                                                                                                                     |
| **B: client journey**                          | `/`, `/chat`, `/app`, `/app/chat`, `/app/brief` (with Request changes, D6), `/app/plan`, `/app/creatives`, `/app/campaigns` and `[id]`, `/app/history`, `/app/settings` (Connect Meta)                                                                                                                                                                                                                                                                                                  | `start` for the landing and chat; `brief_in_client_review` (brief), `plan_in_client_review` (plan), `creatives_in_client_review` (creatives), `creatives_approved` (settings: Connect Meta), `results_in` (campaigns, history); any checkpoint for Home and `/app/chat` |
| **C: admin inbox, brief review, planner**      | `/admin`, `/admin/inbox`, `/admin/clients` and `[id]`, `/admin/briefs/[id]`, `/admin/planner`, `/admin/staff`                                                                                                                                                                                                                                                                                                                                                                           | `intake_in_progress` (inbox), `brief_in_staff_review` (brief review), `brief_approved` (planner); any checkpoint for the dashboard, clients and staff                                                                                                                   |
| **D: studio, publishing, campaigns, insights** | `/admin/studio`, `/admin/publishing`, `/admin/campaigns/[id]`                                                                                                                                                                                                                                                                                                                                                                                                                           | `plan_approved` (studio), `creatives_approved` and `meta_connected` (publishing), `results_in` (campaign)                                                                                                                                                               |

A ends with one Playwright smoke test that walks the routes; B, C and D each extend the journey
test for their part.

## Open questions

Found while writing this map, not covered by D1–D14, and settled in the
[review of PR #20](https://github.com/shahriarkhansakib/wiring.alias/pull/20).

| #   | Question                                                                                                       | Decision                                                                                                                                                                                                                                                                                                                           | Status    |
| --- | -------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------- |
| Q1  | What does the client see on the brief, plan or creatives before staff have approved (`draft`, `staff_review`)? | The [waiting state](#client-area): an `EmptyState` saying the Alias team is preparing it. The client never sees an output staff have not approved.                                                                                                                                                                                 | `decided` |
| Q2  | Who sees `/admin/staff`?                                                                                       | Admins only; operators don't see it in the navigation.                                                                                                                                                                                                                                                                             | `decided` |
| Q3  | How does a skeleton issue reach its starting state in the running app?                                         | The demo toolbar's Reset demo has a checkpoint `Select` (default `start`), built by A, so a reviewer can open C or D's screens before B exists; tests load a checkpoint directly. Checkpoints are replayed from the `start` fixtures through the data-layer actions, not hand-written (see [Demo checkpoints](#demo-checkpoints)). | `decided` |
| Q4  | Where do the creative images come from?                                                                        | Simple illustrations made as SVG in the repo (flat shapes, the product name, the business's colours), not photos: no licensing question, tiny files, and nothing can look like a real brand. Realistic generated images may replace them later, based on the image-generation spike's findings.                                    | `decided` |
