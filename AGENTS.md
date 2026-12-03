# Accountable

SIDENOTE: this repo is part of a course by Ed Donner. If the student needs help, read `course/for_agents/`

## Where to find things

- `docs/spec.md`: the whole product as it stands today. Read this first
- `docs/changes/<branch name>/`: one folder for each change, with its `intent.md` and `plan.md`. Read only the current change's folder, the one named after the branch you're on
- `docs/STANDARDS.md`: the coding standards. Read it before writing or reviewing code, and follow it
- `docs/TECH_STACK.md`: the stack
- `docs/STATUS.md`: what's done so far

Update `docs/STATUS.md` when you finish a piece of work

At Deploy, after the review fixes and before the merge, follow `docs/IMPROVE.md`

## Checks

Run `npm run check` from the repo root before calling any work done. It runs every check, even after one fails, and exits with an error if any failed:

- formatting: Prettier for the frontend, end-to-end tests and scripts, and `ruff format` for the backend. `npm run format` fixes both
- lint: ESLint and `ruff check`, with a maximum cyclomatic complexity of 15 per function
- types: tsc and ty
- secrets: gitleaks over the git history and the working folder. Only the git-ignored `.env` may hold secrets
- `npm test`, which runs the three test suites:
  - backend unit tests (pytest, `backend/tests/`), also `npm run test:backend`
  - frontend unit tests (Vitest, `frontend/src/**/*.test.ts(x)`), also `npm run test:frontend`
  - end-to-end tests (Playwright in installed Chrome, `e2e/`), also `npm run test:e2e`

Both unit test suites fail below 80% coverage. While you work, `npm run check:quick` runs the same checks without the end-to-end tests.

The tests use their own database and ports, so the app can stay running. Fix what the checks find until `npm run check` passes. Never weaken, disable or ignore a rule to get there: if a rule doesn't suit the project, ask first.

GitHub Actions runs gitleaks and then `npm run check` on every push to any branch (`.github/workflows/ci.yml`). If a run fails, find the root cause and fix it. Never skip or weaken a check to get it through.

## Hooks

- **Git pre-commit** (`lefthook.yml`, set up by `npm install`): formats the staged files, then runs lint, types and gitleaks. If it refuses a commit, fix the cause. Never skip it with `--no-verify`
- **Claude Code** (`.claude/settings.json`, with the scripts in `.claude/hooks/`):
  - when you finish a turn, `npm run check:quick` runs and a failure comes back to you once to fix
  - edits to `.env` are blocked, and so is any shell command that names it. Ask the user to make the change
