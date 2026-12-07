---
name: pre-pr-check
description: Run the quick deterministic CI steps locally, in the CI's order, plus only the Playwright specs the change adds or touches, then confirm the issue branch is safe to push and open as a draft pull request into main. Use before saying a task is finished, before pushing, and before opening a PR.
---

# Pre-PR check

## 1. Run the quick CI steps

These follow `.github/workflows/ci.yml`, in the same order. If CI changes, follow `ci.yml` and
update this list. Run them from the repository root, report each result honestly (failures too),
stop at the first failure, fix it, and start again from that step.

**CI `verify` runs the full suite on every push:** the build and **every** Playwright spec. Locally
you run only the quick steps and the specs your change adds or touches. When CI fails, fix the
cause and re-run locally only what failed. The flags print failures only.

| # | CI step | Local command |
| --- | --- | --- |
| 1 | Install dependencies | `pnpm install --frozen-lockfile` (only when `package.json` or the lockfile changed) |
| 2 | Check formatting | `pnpm format:check` (fix with `pnpm format`) |
| 3 | Lint with Biome | `pnpm lint:biome` |
| 4 | Lint architectural boundaries | `pnpm lint:arch` |
| 5 | Check agent config is in sync | `pnpm agents:check` (if it fails, run `pnpm agents:sync` and commit the result) |
| 6 | Test repository scripts | `pnpm test:scripts --reporter=dot` (when `scripts/` changed) |
| 7 | Typecheck | `pnpm typecheck --output-logs=errors-only` |
| 8 | Run unit tests | `pnpm test:unit --output-logs=errors-only` |
| 9 | Build packages and apps | `pnpm build --output-logs=errors-only` (needed before step 11) |
| 10 | Install Playwright Chromium | `pnpm --filter @alias/web exec playwright install chromium` (once per machine) |
| 11 | Run Playwright E2E tests | `pnpm --filter @alias/web exec playwright test e2e/<file>.spec.ts --reporter=line` (added or changed specs only; paths relative to `apps/web`) |

Skip steps 9 to 11 when no spec was added or changed. `pnpm dev:doctor` checks Node, pnpm, the
installed dependencies and the git hooks if a step fails for a setup reason.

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

`<pr.md>` follows `.github/pull_request_template.md`, contains `Closes #<issue>` and has the short
shape the `task` skill describes (step 8): summary, read these closely, preview link, checks.
Report the PR URL, the check results from step 1 in one line, and anything left open.

Never push to `main`, never force-push, never rebase, amend or reset pushed commits, never skip
hooks (`--no-verify`), never mark the PR ready for review, and never merge. If a hook fails,
stop, fix the cause or ask.
