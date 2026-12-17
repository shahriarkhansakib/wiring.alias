# Contributing to the Alias prototype

`main` is the only long-lived branch. Every change, by a person or an AI agent, flows:

**issue → branch → plan on the issue → build with tests → draft PR into `main` → CI `verify` →
review → squash merge**

`main` is protected by a GitHub ruleset: a PR is required, `verify` must pass, squash merge only,
linear history, no force push, no deletion.

## One-time setup (Windows + Git Bash)

Most of the team works on Windows. Run the commands below in **Git Bash**; they are the same on
macOS and Linux.

1. Install the tools:
   - **Node.js 22 LTS** (22.14 or newer) from https://nodejs.org, or through `nvm-windows`.
   - **Git for Windows** (it includes Git Bash) from https://git-scm.com. Keep the default
     "Checkout Windows-style, commit Unix-style line endings"; `.gitattributes` keeps files LF.
   - The **GitHub CLI** from https://cli.github.com, then sign in: `gh auth login`.
   - **Docker Desktop** (for local PostgreSQL 18 and Mailpit).
2. Turn on pnpm at the version the repo expects (`packageManager` in `package.json`):

   ```sh
   corepack enable
   ```

   If `corepack` is not available, install that exact version instead:
   `npm install -g pnpm@<version from package.json>`.

3. Clone and install. `pnpm install` also installs the Husky git hooks.

   ```sh
   git clone https://github.com/shahriarkhansakib/wiring.alias.git
   cd wiring.alias
   pnpm install
   ```

4. Create `.env` in the repo root (see [`README.md`](README.md#getting-started) for the minimal
   local block), check your setup, start local services, and start the app at
   http://localhost:3000:

   ```sh
   pnpm dev:doctor
   pnpm dev:services
   pnpm dev
   ```

5. Once, for the end-to-end tests: `pnpm --filter @alias/web exec playwright install chromium`.

## The task loop

1. **Issue.** Work only from a GitHub issue. Use the Feature or Bug template; the issue needs
   acceptance criteria before anyone starts.
2. **Branch** from an up-to-date `main`:

   ```sh
   git switch main
   git pull --ff-only
   git switch -c <type>/<issue>-<slug>
   ```

3. **Plan.** Post a plan as a comment on the issue (what you found, files, tests, open questions
   with your default answers; about a page at most). Then build. Wait for an answer first only
   when an open question would change product behaviour.
4. **Build.** Commit as often as you like on the branch. Add tests in happy / edge / error
   sections. Update the `AGENTS.md` of every folder whose behaviour you change.
5. **Check.** `pnpm check`, `pnpm lint:arch`, `pnpm agents:check`, `pnpm typecheck`,
   `pnpm test:unit`, and the Playwright specs you added or changed (the `pre-pr-check` skill
   lists the steps). CI `verify` runs the full suite, every Playwright spec included. The
   pre-commit and pre-push hooks run part of this; never skip them with `--no-verify`. If a hook
   fails, fix the cause.
6. **PR.** Push the branch and open a **draft** PR into `main`. Fill in the template, including
   `Closes #<issue>`, and say what changed and **why** in your own words.
7. **Review and merge.** CI `verify` must be green. Sakib normally reviews, marks the PR ready and
   squash-merges it. When he is unavailable, the PR's author may squash-merge once `verify` is
   green and someone has reviewed the PR. The squash commit uses the PR title, so make the title
   a conventional commit. Agents never merge.

Never rebase, force-push, `git reset --hard` shared work, push to `main`, or delete remote branches.
To bring in new `main` commits, merge `main` into your branch.

## Naming

| What                | Format                                             | Example                           |
| ------------------- | -------------------------------------------------- | --------------------------------- |
| Branch              | `<type>/<issue>-<slug>`                            | `feat/12-intake-quick-replies`    |
| Commit and PR title | `<type>(<scope>): <what>`                          | `feat(intake): add quick replies` |
| Types               | `feat`, `fix`, `chore`, `docs`, `refactor`, `test` |                                   |

## Definition of done

The PR template's checklist is the definition of done:

- the issue's acceptance criteria are met and checked in the Vercel preview;
- tests are in happy / edge / error sections;
- CI `verify` is green;
- every changed folder's `AGENTS.md` is updated;
- `messages/en.json` holds every new user-facing string (once i18n exists);
- no secrets, real data, debug logs or unrelated changes;
- the author can explain every line of the PR.

## Working with AI agents

We use AI coding agents. Whoever opens a PR is responsible for every line in it, and agent-written
code meets the same review bar as hand-written code. **You can't merge what you can't explain.**

Agent instructions live in `AGENTS.md` and `.agents/`; see `docs/agents/README.md` for how each tool
finds them. Run `pnpm agents:sync` after editing them.

- **`/task <issue>`** (the `task` skill) runs the loop above: reads the issue, refuses a dirty tree
  or an issue without acceptance criteria, branches, posts a plan and continues (it **waits**
  only when an open question would change product behaviour), implements, checks, reviews, pushes
  and opens a draft PR.
- **Reviewer.** In Claude Code, the `reviewer` subagent (`.claude/agents/reviewer.md`) reviews the
  branch read-only and ranks findings blocker / should-fix / nit. It is Claude Code-only: in
  Antigravity or other tools, go through `.agents/skills/task/review-checklist.md` by hand.
- **Guardrails.** In Claude Code, `.claude/settings.json` denies the forbidden commands (merge,
  ready, approve, force-push, rebase, `reset --hard`, pushing to `main`, deleting remote branches,
  discarding local work with `git restore .`, `git checkout -- .`/`-f`, `git clean -f`,
  `git stash drop`/`clear`, `git switch --discard-changes`/`-f` or `git branch -D`/`-f`/`-M`/`-C`,
  `--no-verify`, reading `.env` files), and the `scripts/agent-guard.mjs` hook catches variants the
  deny rules miss (reordered flags, `&&` chains, `bash -c`, `$(...)`, `gh api .../merge`). Agent
  commits and PRs carry no AI attribution (`attribution` in the same file).

These guardrails are a **best-effort speed bump, not a security boundary**: a git alias, a script,
or a command written another way can get around them. **The real enforcement is the GitHub
ruleset on `main`.** Agents never merge, approve or mark a PR ready.
