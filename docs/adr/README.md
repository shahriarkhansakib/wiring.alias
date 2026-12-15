# Architecture Decision Records

An ADR records one significant decision: the context, the options we considered, what we chose
and what follows from it. Write one when choosing or changing a technology, a folder boundary, a
data rule or a security policy. The `write-adr` skill (`.agents/skills/write-adr/SKILL.md`) has
the template.

Files are numbered in order: `0001-<short-kebab-title>.md`, `0002-…`. An accepted ADR is never
rewritten; a new ADR supersedes it.

## Decisions

- [0001. Styling system: Tailwind CSS v4 + shadcn/ui](0001-styling-system.md)
- [0002. Real backend: a Hono API in this repo, Postgres, Better Auth](0002-real-backend.md)
