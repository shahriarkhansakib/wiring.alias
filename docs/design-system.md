# Design system

The foundation every screen uses: tokens, themes, type and the first components. See them live
at `/design` (internal and `noindex`; linked from the demo toolbar on every page). Why Tailwind CSS v4 + shadcn/ui:
[ADR 0001](adr/0001-styling-system.md).

## Principles

1. **Neutral first, one accent.** Surfaces, text and borders are neutral greys with a slight warm
   tint. Amber marks the single most important action on a screen, the selected item and the
   focus ring. Nothing else is amber, except the dark/light amber-hued `--channel-website` token
   used strictly in the four `/admin/inbox` channel places.
2. **Structure through surfaces, not lines.** Use surface steps (background → card → popover)
   before adding borders. Borders are 1px and low-contrast.
3. **Status colours are not the accent.** `warning` is orange-red, clearly away from the amber,
   so a primary button never reads as a warning.
4. **Calm motion.** 150–200 ms ease-out for state changes, nothing decorative, and everything
   respects `prefers-reduced-motion`.
5. **Accessible in both themes.** Every text/background pair meets WCAG AA in both themes. This is
   tested (`apps/web/test/contrast.test.ts`), not eyeballed.

## Where things live

| What                                                                    | Where                                                            |
| ----------------------------------------------------------------------- | ---------------------------------------------------------------- |
| Token values (the only place)                                           | `apps/web/src/styles/tokens.css`                                 |
| Tokens → Tailwind utilities, base styles, focus outline, reduced motion | `apps/web/src/app/globals.css`                                   |
| Fonts (self-hosted)                                                     | `apps/web/src/app/fonts.ts`                                      |
| Theme provider and toggle                                               | `apps/web/src/components/theme-provider.tsx`, `theme-toggle.tsx` |
| Generated components (shadcn primitives)                                | `apps/web/src/components/ui/`                                    |
| Alias components (hand-written)                                         | `apps/web/src/components/`                                       |
| Strings                                                                 | `apps/web/messages/en.json`                                      |

## Tokens

Colours are OKLCH CSS variables in shadcn's naming, so `shadcn add` output works unchanged.
`:root` is the light theme, `.dark` the dark theme. Use them through utilities: `bg-card`,
`text-muted-foreground`, `border-input`, `ring-ring`.

| Token                                                                           | Use                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `background` / `foreground`                                                     | Page surface and body text                                                                                                                                                                                                              |
| `card`, `popover` (+ `-foreground`)                                             | Raised surfaces, one step and two steps above the background                                                                                                                                                                            |
| `primary` (+ `-foreground`)                                                     | The amber fill for the one main action; near-black text on it                                                                                                                                                                           |
| `secondary`, `muted`, `accent` (+ `-foreground`)                                | Quiet fills: secondary buttons, muted areas, hover                                                                                                                                                                                      |
| `muted-foreground`                                                              | Secondary text; passes AA on background, card and muted                                                                                                                                                                                 |
| `destructive`, `success`, `warning`, `info` (+ `-foreground`)                   | Status fills with their own text colour                                                                                                                                                                                                 |
| `channel-website`, `channel-whatsapp`, `channel-messenger`, `channel-instagram` | Soft `/admin/inbox` per-channel accents (`--channel-website` is hue-75 amber, narrowing the single-accent rule) — used ONLY on list avatar rings, filter tab icons + underlines, list-item channel labels, and chat-header channel text |
| `link`                                                                          | Link text. A darker amber in light (amber on white is too faint), a lighter one in dark                                                                                                                                                 |
| `ring`                                                                          | The focus outline. Same darker amber in light, ≥ 3:1 on every surface                                                                                                                                                                   |
| `border`                                                                        | Decorative 1px separators                                                                                                                                                                                                               |
| `input`                                                                         | Control outlines; ≥ 3:1 (WCAG 1.4.11)                                                                                                                                                                                                   |

Other scales:

- **Type:** `text-xs` 12px … `text-4xl` 36px, each with its line height. Body is 16px
  (`text-base`) in the client area and 14px (`text-sm`) in the admin panel. Inputs are 16px below
  `md`, because iOS zooms the page when a smaller input gets focus. Numbers in tables and money use
  `tabular-nums`.
- **Fonts:** Geist Sans (`font-sans`), Geist Mono (`font-mono`) for codes and links, and Noto Sans
  Bengali for `৳` (and Bangla later). Noto is first in the stack but limited by `unicode-range` to
  Bengali characters, so Latin text uses Geist and Noto downloads only when needed.
- **Radius:** controls `rounded-lg` (8px), cards `rounded-xl` (12px), pills `rounded-full`.
- **Shadows:** `shadow-sm` / `md` / `lg` for the light theme; in dark they are nearly invisible
  and surfaces separate by lightness instead.
- **Motion:** `--duration-fast` (150ms, the default for every transition) and `--duration-normal`
  (200ms, use `duration-(--duration-normal)`), with an ease-out curve; reduced motion turns them
  off.
- **Spacing:** Tailwind's default 4px scale, no custom spacing tokens.

## The accent: do and don't

| Do                                                       | Don't                                |
| -------------------------------------------------------- | ------------------------------------ |
| Use amber for the **one** primary button per view        | Put two amber buttons side by side   |
| Mark the selected navigation item with amber             | Use amber text on light backgrounds  |
| Let the focus ring be amber (the darker `ring` in light) | Use amber for warnings or any status |
| Put near-black text (`primary-foreground`) on amber      | Put white text on amber              |

## Focus, states and themes

- Focus is one rule in `globals.css`: a 2px solid `ring` outline on `:focus-visible`. Don't add
  `outline-none` to interactive elements.
- Every component shows hover, focus-visible, disabled and invalid (`aria-invalid`) states.
- Themes: `next-themes` puts `.dark` on `<html>`, defaults to the system setting, remembers the
  choice, and sets the class before paint (no flash). The toggle offers Light / Dark / System.

## Components

`ui/` holds the **shadcn primitives**: generated, then themed with tokens. The files next to it in
`components/` are the **Alias components**: hand-written, product-specific pieces every screen
reuses. Every one is on `/design`.

| Component                                | Where                   | Use it for                                                             | Accessibility                                                                                                                            |
| ---------------------------------------- | ----------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                                 | `ui/button`             | Actions; one `primary` per view                                        | `loading` keeps focus (`aria-disabled`, `aria-busy`) and ignores clicks; a client component                                              |
| `Input`, `Label`, `Textarea`             | `ui/`                   | Text entry; Textarea for chat input and comments                       | Always a `Label` with `htmlFor`; mark errors with `aria-invalid`                                                                         |
| `Switch`                                 | `ui/switch`             | On/off settings that apply at once (AI / human takeover)               | `role="switch"`; Space toggles; needs a `Label`                                                                                          |
| `Select`                                 | `ui/select`             | One option from a short list (admin filters)                           | Arrow keys, type-ahead, Esc; label the trigger                                                                                           |
| `Tabs`                                   | `ui/tabs`               | Views of the same content                                              | Arrow keys move between tabs                                                                                                             |
| `DropdownMenu`                           | `ui/dropdown-menu`      | Row actions, account menu                                              | Arrow keys; Esc returns focus to the trigger                                                                                             |
| `Dialog`                                 | `ui/dialog`             | Confirm approve / request changes                                      | Traps focus, Esc closes, focus returns; needs a `DialogTitle`                                                                            |
| `Sheet`                                  | `ui/sheet`              | Mobile navigation in the client area                                   | As Dialog; needs a `SheetTitle`                                                                                                          |
| `Tooltip`                                | `ui/tooltip`            | Hints on icon buttons                                                  | Opens on focus and hover; never the only label                                                                                           |
| `Toaster` / `toast()`                    | `ui/sonner`             | "Brief approved", "Published"                                          | Mounted once in the root layout; polite live region; follows the theme                                                                   |
| `Table`                                  | `ui/table`              | Admin lists                                                            | Scrolls inside a focusable region named by `label`; number columns `text-right tabular-nums`                                             |
| `Avatar`                                 | `ui/avatar`             | People                                                                 | Initials only (no photos); `aria-hidden` when the name is next to it                                                                     |
| `Skeleton`, `Separator`, `Card`, `Badge` | `ui/`                   | Loading shapes, structure, surfaces, short labels                      | Skeleton and Separator are decorative                                                                                                    |
| `ApprovalStatusBadge`                    | `approval-status-badge` | Status of a brief, budget plan or creatives                            | Text + icon for every status; never amber                                                                                                |
| `ChatBubble`                             | `chat-bubble`           | One chat message; `viewer` picks whose side sits at the end            | Plain text only; `<time>` in Dhaka time; AI and staff differ by icon and text                                                            |
| `TypingIndicator`                        | `typing-indicator`      | "Alias is typing…"                                                     | `role="status"`; dots stop under reduced motion                                                                                          |
| `ChatComposer`                           | `chat-composer`         | The message box under a conversation (`/chat`, `/app/chat`, the inbox) | Enter sends, Shift+Enter is a new line, IME never sends; blank can't be sent; `disabledReason` is shown and tied with `aria-describedby` |
| `Stepper`                                | `stepper`               | The client's journey progress                                          | `<ol>`; `aria-current="step"`; complete steps say so                                                                                     |
| `Money`                                  | `money`                 | Every amount of taka                                                   | Integer poisha only; throws on anything else                                                                                             |
| `CreativePreview`                        | `creative-preview`      | One ad in its Feed (1:1) or Story (9:16) frame; takes a `Creative`     | A named `group`; the image has its `imageAlt`; the call to action is a label, never a button                                             |
| `MetricTile`                             | `metric-tile`           | One campaign number (a count, a percentage or `Money`)                 | A `<dl>`: the label is the term; value in `tabular-nums`; the screen passes a dash when it can't be worked out                           |
| `EmptyState`                             | `empty-state`           | Nothing to show yet                                                    | Icon is decorative; the title and description carry the meaning                                                                          |
| `LoadingState`                           | `loading-state`         | Content is loading                                                     | `role="status"` with a hidden "Loading…"                                                                                                 |
| `ErrorState`                             | `error-state`           | Loading or an action failed                                            | `role="alert"`; `onRetry` is a function, so the screen must be a client component                                                        |

### Button styles outside a Button

To give another element the Button's look (most often a `<Link>`), use `buttonVariants`:

- in a **server component**, import it from `@/components/ui/button-variants` (plain data and a pure
  function, no `'use client'`): `<Link className={buttonVariants({ variant: 'outline' })}>`;
- in a **client component** (and in shadcn-generated code such as `alert-dialog`), either path
  works; `@/components/ui/button` re-exports it.

`button.tsx` itself is a client component, so a server component importing `buttonVariants` from
it would get a client reference instead of the function.

### Text in shared components

Content (titles, messages, labels, names) arrives **as props, already translated** by the screen.
A component's own fixed words ("Try again", "Loading…", "Alias is typing…", status names) live in
`messages/en.json` under one namespace per component (`errorState`, `loadingState`,
`typingIndicator`, `approvalStatus`, …).

### Dates and times

Format them with next-intl (`useFormatter().dateTime`), never `toLocaleString`. The time zone is
fixed to `Asia/Dhaka` in `src/i18n/request.ts`, so the server and the browser print the same
text and hydration never mismatches. Times arrive as ISO 8601 strings **with an offset** (`Z` or
`+06:00`); `ChatBubble` shows no time for a string without one, because each runtime would read it
in its own local time.

## Add or change a token

1. Edit `apps/web/src/styles/tokens.css`, in **both** `:root` and `.dark` (the contrast test
   fails if a token exists in only one theme).
2. For a new colour, map it in the `@theme inline` block of `globals.css`
   (`--color-<name>: var(--<name>);`) and add it to `COLOUR_TOKENS` on the `/design` page.
3. If it is used for text, a ring or an outline, add the pair to `apps/web/test/contrast.test.ts`.
4. Run `pnpm --filter @alias/web test:unit` and check `/design` in both themes.

## Add a shadcn component

1. Generate it: `pnpm dlx shadcn@<version> add <name>` in `apps/web` (use a version older than
   one day: the workspace's `minimumReleaseAge` blocks newer ones).
2. Run `pnpm check:fix`, then theme it with tokens only: no colour values, no arbitrary
   `bg-[…]` / `text-[…]` / `shadow-[…]` utilities, no half-transparent focus rings
   (`pnpm test:unit` catches the first two).
3. Show every variant and state on `/design`, with its strings in `messages/en.json`.
4. List the generated file in the PR's "generated" section, and call out your edits to it.
