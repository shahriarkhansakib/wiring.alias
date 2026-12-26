---
trigger: always_on
description: "Public repo, secrets, real data and destructive commands."
---

# Security

- This repository is **public**. Never commit secrets, tokens, passwords, real personal data or
  real client data. Real secrets live in Vercel and Neon (and locally in gitignored `.env`); if a
  task needs a new secret, document it in `.env.example` and `docs/backend-setup.md` and ask the
  owner to provision it.
- Never read, print, copy or commit any env file other than `.env.example` (`.env`, `.env.local`,
  `.env.development`, `.env.test`, `.env.staging`, `.env.production` and their `.local` forms).
- Test and seed data is fictional: invented Bangladeshi businesses, people and numbers. No real people's
  photos, real brands' ads or logos.
- No external third-party API calls: never call a real LLM or Meta endpoint, in code or in tests.
  Same-origin calls to the app's own Hono API (`/api/*`) are real.
- Ask before running anything destructive or irreversible: `rm -rf`, deleting branches, or
  discarding someone's local work.
- Follow the hard rules in the root `AGENTS.md` (Git): never merge, approve or mark a PR ready,
  never push to `main`, never force-push, rebase or `reset --hard`, never discard local work
  (`git restore .`, `git checkout -- .` / `-f`, `git clean -f`, `git stash drop` / `clear`,
  `git switch --discard-changes` / `-f`, `git branch -D` / `-f` / `-M` / `-C`), never delete
  remote branches, never skip hooks with `--no-verify`. Push only your issue branch, after the
  `pre-pr-check` skill passes.
- Never tick "I can explain every line" in a PR description: that box is the human reviewer's
  statement.
