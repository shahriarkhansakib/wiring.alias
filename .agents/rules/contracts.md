---
trigger: glob
globs: "packages/contracts/**"
description: "Rules for shared Zod contracts."
---

# Contract rules

- Only `zod` as a dependency; no I/O, framework imports or app logic (`pnpm lint:arch` rejects any
  other import in `src/`; tests may import `vitest`).
- Schemas first: every entity the app shows (brief, budget plan, creative, campaign, message,
  client, …) gets a schema here before any fixture or screen uses it.
- Name the schema `<Name>Schema` and export its inferred type as `<Name>`:
  `export const BriefSchema = z.object(...)` then `export type Brief = z.infer<typeof BriefSchema>`.
- Money is an integer in poisha (`BdtAmountSchema`), never a float. Format it only for display.
- `.describe()` on every field whose meaning is not obvious.
- Re-export new files from `src/index.ts` (with the `.js` suffix); consumers import from
  `@alias/contracts`.
- A contract change updates every fixture, data function, screen and test that uses it, in the
  same pull request.
