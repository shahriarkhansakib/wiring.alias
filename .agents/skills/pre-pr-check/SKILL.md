---
name: pre-pr-check
description: Run every check the CI runs, in the CI's order, then confirm the issue branch is safe to push and open as a draft pull request into main. Use before saying a task is finished, before pushing, and before opening a PR.
---

# Pre-PR check

## 1. Run the CI steps

These are the steps of `.github/workflows/ci.yml`, in the same order. If CI changes, follow
`ci.yml`, and update this list. Run them from the repository root and report each result
honestly, including failures. Stop at the first failure, fix it, and start again.

`pnpm dev:doctor` first checks Node, pnpm, the installed dependencies and the git hooks.

| # | CI step | Command |
| --- | --- | --- |
| 1 | Install dependencies | `pnpm install --frozen-lockfile` |
| 2 | Check formatting | `pnpm format:check` (fix with `pnpm format`) |
| 3 | Lint with Biome | `pnpm lint:biome` |
| 4 | Lint architectural boundaries | `pnpm lint:arch` |
| 5 | Check agent config is in sync | `pnpm agents:check` (if it fails, run `pnpm agents:sync` and commit the result) |
| 6 | Test repository scripts | `pnpm test:scripts` |
| 7 | Typecheck | `pnpm typecheck` |
| 8 | Run unit tests | `pnpm test:unit` |
| 9 | Build packages and apps | `pnpm build` |
| 10 | Install Playwright Chromium | `pnpm --filter @alias/web exec playwright install chromium` (once per machine; CI adds `--with-deps`) |
| 11 | Run Playwright E2E tests | `pnpm test:e2e` |

## 2. Confirm before pushing

- You are on an issue branch named `<type>/<issue>-<slug>`, never `main`
  (`git branch --show-current`).
- Commits use conventional messages (`<type>(<scope>): <what>`) with no AI attribution. Several
  commits are fine: the PR is squash-merged.
- Every changed folder's `AGENTS.md` still describes what the code does.
- New or changed test suites use happy / edge / error sections.
- `git diff origin/main...HEAD` contains no `.env` file, no secret, key, token or password, no
  real personal or client data, no network call, no debug logs and no unrelated changes. Never
  open a `.env` file to check; check the diff.

## 3. Push and open the draft PR

```sh
git push -u origin <type>/<issue>-<slug>
gh pr create --draft --base main --title "<type>(<scope>): <what>" --body-file <pr.md>
```

`<pr.md>` follows `.github/pull_request_template.md` and contains `Closes #<issue>`. Report the
PR URL, the check results from step 1, and anything left open.

Never push to `main`, never force-push, never rebase, amend or reset pushed commits, never skip
hooks (`--no-verify`), never mark the PR ready for review, and never merge. If a hook fails,
stop, fix the cause or ask.
