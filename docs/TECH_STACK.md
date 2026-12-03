This project will use the following high level technical stack:

1. Node.js 26, the current LTS (24 or later works) / TypeScript for the frontend, using React and Vite, in `frontend/`
2. Python 3.12 for the backend using uv, with FastAPI, in `backend/`, with `pyproject.toml` and `uv.lock` at the repo root

The frontend gets its data from the backend's JSON API. The backend keeps the data in a local SQLite database file, using SQLAlchemy Core with no raw SQL, and fills it with the sample data when the database is new.

Prefer popular, well-supported libraries to custom code, such as for the data tables, the charts and the drag-and-drop pipeline. Don't hand-roll what a mature library does well.

For now it runs locally. Later, Supabase will provide sign-in and the database, and the app will be deployed to Render.

Commands are npm scripts in a `package.json` at the repo root, with `frontend/` as an npm workspace, so they work the same on Mac, Linux and Windows:

- `npm run dev` starts the backend and the frontend together
- `npm run check` runs every check: formatting, lint, types, secrets and all the tests
- `npm run check:quick` runs the same checks without the end-to-end tests
- `npm run format` fixes the formatting
- `npm test` runs all the tests and fails if any test fails, or if unit tests cover less than 80% of the code
- `npm run seed` resets the database to the sample data

`docs/STATUS.md` says how to run the app. `README.md` is the course's own guide, so leave it as it is.

Testing will cover:

1. Unit tests for the frontend, using Vitest
2. Unit tests for the backend, using pytest
3. End-to-end tests of the whole app in a browser, in `e2e/`, using Playwright Test (`@playwright/test`) with the installed Google Chrome. They start the app themselves, so `npm test` needs nothing else running.

The tests use a database of their own, so running them never changes your data.

The checks use:

1. Prettier and ESLint for the frontend, with the recommended TypeScript, React Hooks and accessibility rules, and tsc for types
2. ruff and ty for the backend
3. gitleaks for secrets. It's installed separately, not by npm or uv

GitHub Actions runs the checks on every push, on Ubuntu with the Google Chrome already on GitHub's runner. `.github/workflows/ci.yml` sets the Node, gitleaks and action versions.

lefthook runs the git pre-commit hook, which `npm install` sets up. The `allowScripts` entry in `package.json` lets lefthook's install script do that.

typescript-eslint doesn't support TypeScript 7 yet, so the repo root has TypeScript 6 for ESLint to use. `frontend/` has TypeScript 7, which checks the types. When typescript-eslint supports 7, remove `typescript` from the root `package.json`. The `overrides` entry there lets `eslint-plugin-jsx-a11y` run with ESLint 10, which its latest release doesn't list yet.
