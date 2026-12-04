---
name: write-adr
description: Record an architecture decision as a numbered ADR in docs/adr. Use when choosing or changing a technology, a folder boundary, a data rule or a security policy.
---

# Write an ADR

1. List `docs/adr/` and take the next number (`0001`, `0002`, …; `README.md` is not an ADR).
2. Create `docs/adr/<number>-<short-kebab-title>.md`:

   ```md
   # <number>. <Title>

   - **Status:** Proposed | Accepted | Superseded by ADR-<number>
   - **Date:** YYYY-MM-DD

   ## Context

   The problem and the constraints, as facts, not opinions.

   ## Options considered

   Each option with its main pro and its main con.

   ## Decision

   What we chose, stated plainly.

   ## Consequences

   What gets easier, what gets harder, and what we must now do.
   ```

3. Keep it to about one page. Link it from the affected folder's `AGENTS.md` and add it to the
   list in `docs/adr/README.md`.
4. To reverse a decision, write a new ADR that supersedes the old one and update the old one's
   status. Never rewrite history.
