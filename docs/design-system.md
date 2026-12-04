# Design system

The foundation every screen uses: tokens, themes, type and the first components. See them live
at `/design` (internal, not linked from the product). Why Tailwind CSS v4 + shadcn/ui:
[ADR 0001](adr/0001-styling-system.md).

## Principles

1. **Neutral first, one accent.** Surfaces, text and borders are neutral greys with a slight warm
   tint. Amber marks the single most important action on a screen, the selected item and the
   focus ring. Nothing else is amber.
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
| Generated components                                                    | `apps/web/src/components/ui/`                                    |
| Strings                                                                 | `apps/web/messages/en.json`                                      |

## Tokens

Colours are OKLCH CSS variables in shadcn's naming, so `shadcn add` output works unchanged.
`:root` is the light theme, `.dark` the dark theme. Use them through utilities: `bg-card`,
`text-muted-foreground`, `border-input`, `ring-ring`.

| Token                                                         | Use                                                                                     |
| ------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| `background` / `foreground`                                   | Page surface and body text                                                              |
| `card`, `popover` (+ `-foreground`)                           | Raised surfaces, one step and two steps above the background                            |
| `primary` (+ `-foreground`)                                   | The amber fill for the one main action; near-black text on it                           |
| `secondary`, `muted`, `accent` (+ `-foreground`)              | Quiet fills: secondary buttons, muted areas, hover                                      |
| `muted-foreground`                                            | Secondary text; passes AA on background, card and muted                                 |
| `destructive`, `success`, `warning`, `info` (+ `-foreground`) | Status fills with their own text colour                                                 |
| `link`                                                        | Link text. A darker amber in light (amber on white is too faint), a lighter one in dark |
| `ring`                                                        | The focus outline. Same darker amber in light, ≥ 3:1 on every surface                   |
| `border`                                                      | Decorative 1px separators                                                               |
| `input`                                                       | Control outlines; ≥ 3:1 (WCAG 1.4.11)                                                   |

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
