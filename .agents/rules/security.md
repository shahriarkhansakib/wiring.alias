---
trigger: always_on
description: "Public repo, secrets, real data and destructive commands."
---

# Security

- This repository is **public**. Never commit secrets, tokens, passwords, real personal data or
  real client data. The prototype needs no secrets and has no env files; if a task seems to need
  one, stop and ask.
- Never read, print, copy or commit any env file other than `.env.example` (`.env`, `.env.local`,
  `.env.development`, `.env.test`, `.env.staging`, `.env.production` and their `.local` forms).
- Mock data is fictional: invented Bangladeshi businesses, people and numbers. No real people's
  photos, real brands' ads or logos.
- No network calls: never call a real API, LLM or Meta endpoint, in code or in tests.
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
