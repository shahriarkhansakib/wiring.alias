# 0001. Styling system: Tailwind CSS v4 + shadcn/ui

- **Status:** Accepted
- **Date:** 2026-12-04

## Context

The prototype needs a styling system before any screen is built (issue #3). The constraints:

- **Accessibility:** WCAG 2.2 AA in light and dark themes; keyboard and screen-reader support for
  every control.
- **Ownership:** the team must understand and own every line it ships (`AGENTS.md`, "You can't
  merge what you can't explain").
- **Reuse:** the UI should move into the main Alias app later with little rework. Main's UI is
  plain CSS variables today, so this decision becomes main's too.
- **Learning curve:** a small team, several new to frontend work.
- **AI-tool fluency:** most code is written with AI coding agents, so the system they know best
  produces the fewest mistakes.
- Light and dark themes from one set of tokens, one warm accent, a calm minimal look.

## Options considered

1. **Tailwind CSS v4 + shadcn/ui** (Radix primitives, lucide icons). Tokens are CSS variables
   mapped into utilities with `@theme`; components are generated into our repo as source code.
   - Pro: we own the component code; Radix handles focus, keyboard and ARIA; CSS variables carry
     over to main unchanged; the stack AI tools know best.
   - Con: long class strings take getting used to; generated components need theming and review.
2. **CSS Modules + our own tokens.** Plain CSS per component, tokens as CSS variables.
   - Pro: closest to main's current CSS; no new framework to learn.
   - Con: every accessible primitive (focus management, ARIA, keyboard) is ours to build and test;
     slowest path to a full component set.
3. **A packaged component library (MUI or Mantine).**
   - Pro: many finished, accessible components out of the box.
   - Con: the code lives in `node_modules`, so restyling to our look means fighting the library's
     theme system; heavier runtime (MUI's CSS-in-JS); harder to lift into main without taking the
     whole library along.

## Decision

Tailwind CSS v4 (CSS-first configuration, no `tailwind.config.*`) + shadcn/ui on Radix
primitives, with lucide icons. Design values are CSS variables in `apps/web/src/styles/tokens.css`
(`:root` for light, `.dark` for dark), in shadcn's token names, mapped into Tailwind with
`@theme inline`. Generated components live in `apps/web/src/components/ui/` and are themed only
through tokens.

## Consequences

- Easier: building screens from tokens and components only; switching themes; adding a shadcn
  component (generate → theme → show on `/design`); moving tokens to main, since they are plain
  CSS variables.
- Harder: reviewing generated code. Every PR lists generated files separately, and edits to them
  are called out.
- We must keep design values in `tokens.css` only. Tests enforce it: the contrast test checks
  the text, focus-ring and input-outline pairs it lists, in both themes, and the
  hard-coded-values test rejects colour literals and arbitrary colour, size or shadow utilities
  in `src/app` and `src/components`.
- Biome parses Tailwind's CSS directives through `css.parser.tailwindDirectives` in `biome.json`.
- `docs/design-system.md` is the day-to-day guide; this ADR records why.
