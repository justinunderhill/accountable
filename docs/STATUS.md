# Status

The MVP from `docs/changes/mvp/plan.md` and dark mode from `docs/changes/dark-mode/plan.md` are built, and `npm run check` passes.

## How to run it

You need Node 24 or later, [uv](https://docs.astral.sh/uv/) and Google Chrome. `npm run check` and the pre-commit hook also need [gitleaks](https://github.com/gitleaks/gitleaks#installing).

| Command | What it does |
|---|---|
| `npm run dev` | Installs anything missing, starts the API (port 8000) and the web app (port 5173), and prints the address: http://localhost:5173. Ctrl+C stops both. |
| `npm run seed` | Resets the data to the sample data. Works while the app is running; refresh the browser afterwards. |
| `npm test` | Runs the backend tests (pytest), the frontend tests (Vitest) and the end-to-end tests (Playwright in Chrome). Every suite runs even if an earlier one fails, then a summary shows, and it exits with an error if any failed or a unit test suite covers less than 80% of the code. |
| `npm run check` | Runs every check: formatting, lint, types, secrets and `npm test`. |
| `npm run check:quick` | The same checks without the end-to-end tests. |
| `npm run format` | Fixes the formatting. |

- The first `npm run dev` needs the internet once, for `npm install` and for uv to fetch Python 3.12 and the backend packages. After that the app runs offline.
- The data lives in `data/accountable.db`, which git ignores. Set `ACCOUNTABLE_DB_PATH` to keep it somewhere else. The app creates and seeds the file if it's missing.
- `ACCOUNTABLE_API_PORT` and `ACCOUNTABLE_WEB_PORT` change the ports.
- The tests use their own database in the system temp folder and their own ports (8010 and 5180), so they never touch your data and can run while the app is open.

## Done

- **Plan, Design and Build docs.** `docs/changes/mvp/intent.md`, `docs/spec.md` (mockup C chosen) and `docs/changes/mvp/plan.md`.
- **Phase 1, skeleton and the one command.** `npm run dev` installs what's missing and starts both servers. Ctrl+C stops both on Windows, tested with a real Ctrl+C. The Midnight rail links to all eight routes.
- **Phase 2, database, rules and sample data.** SQLAlchemy Core tables, with foreign keys switched on for every connection, the exactly-one-link check on activities and the spec's indexes. `rules.py` holds the business rules. The seed is deterministic and relative to today: 25 organizations, 80 contacts, 67 deals with stage history, and 250 activities.
- **Phase 3, records API.** List, create, detail, update, delete and `delete-impact` for each record, with the three delete rules and the `409` for a contact on deals. Timelines, `move`, `GET /pipeline`, a `422` with a message for each field, and `404`s.
- **Phase 4, dashboard API.** Every figure is checked against a hand-worked dataset with a fixed today.
- **Phase 5, frontend foundations.** API client, query hooks, formatting, UI pieces, the data table, the delete confirmation and the four forms.
- **Phase 6, tables, record pages and activities.** Three tables (status tabs on contacts), three record pages with linked records, timelines with follow-up chips, and the deal page's stage control.
- **Phase 7, pipeline board.** dnd-kit board with pointer and keyboard moves (Space picks up, arrows move, Space drops, Enter opens). Totals update before the server answers, moves go one at a time, and a failed move rolls back.
- **Phase 8, dashboard.** Mockup C's layout, with tooltips and stage labels on every chart.
- **Phase 9, finish and check.** See below.
- **Docs reorganized for future changes.** `docs/spec.md` now describes the whole product, checked against the code. Each change gets a folder in `docs/changes/`, and the MVP's intent and plan are in `docs/changes/mvp/`.
- **Coding standards.** `docs/STANDARDS.md` is linked from `AGENTS.md`, and reviews check changes against it.
- **`npm run check`.** Formatting, lint, types, secrets and every test in one command, with a maximum complexity of 15 and at least 80% unit test coverage on each side. `npm run check:quick` skips the end-to-end tests. The code has no lint or type suppressions.
- **Hooks.** A lefthook pre-commit hook formats the staged files, then runs lint, types and gitleaks, in about 7 seconds. Two Claude Code hooks run `npm run check:quick` at the end of each turn and block edits to `.env`. `AGENTS.md` describes all three.
- **CI.** `.github/workflows/ci.yml` runs gitleaks and then `npm run check` on every push to any branch. If it fails, the run has the Playwright report to download.
- **Improvement step.** `docs/IMPROVE.md` says how to improve the harness at Deploy, after the review fixes and before the merge. `AGENTS.md` points to it.
- **Dark mode.** A toggle at the bottom of the rail switches every page, and the choice is kept in the browser. Every color is a token in `tokens.css`, with the dark values in one block, and `colors.test.ts` fails if a color is written out anywhere else. `index.html` applies the saved mode before the first paint. Screenshots are in `docs/changes/dark-mode/`.
  - **Light mode is unchanged.** 71 screenshots of pages, forms, dialogs, messages, hovers and a drag match the code from before the change, with no pixels different outside the toggle. They were taken with Chrome's GPU drawing off, because the GPU smooths rounded corners slightly differently once the toggle is on the page. The only changes since are in "Fixes from the dark mode review".
  - **Dark text is readable.** `e2e/dark-mode.spec.ts` measures the text on each screen, and on each page with each kind of link, button and row hovered, and expects 4.5:1 or better. A person has checked Chrome's own popups by eye: the date picker, and the Stage and Status lists.

## Checks in Phase 9

- **Speed.** With 3,000 contacts, 3,000 deals and 5,000 activities, every list, the pipeline and the dashboard answer in under 0.1 s (`test_scale.py` allows 1 s). As the spec's Pipeline section says, Won and Lost show their 100 most recent cards by close date, with a link to the deals table filtered to that stage (`/deals?stage=won`), and open columns show every card. Column totals count every card. Measured with that test data, which has about 500 deals in every column, the board takes about 2.7 s to open and a drag about 3 s. Real pipelines with a few hundred open deals are much quicker. Capping the open columns too would bring both under 1 s, but the spec says every open card stays droppable, so that's a decision for the spec.
- **Order and state.** `npm test` ran twice in a row with the same result: 152 pytest, 53 Vitest and 32 Playwright tests passed.
- **Console.** Every end-to-end test fails on a console error or a failed API call. A scripted walk through the dashboard, forms, a drag, the delete dialogs, timelines and filtered tables logged no errors or warnings.

## Fixes from the first review

- The API refuses requests addressed to any host but `localhost` or `127.0.0.1`, which stops another website reading the data through DNS rebinding.
- Tables stay on the same page after a save or delete (moving back only if that page no longer has rows), and go back to page 1 when the sort, search or status tab changes.
- `npm run dev` installs npm packages again whenever a package file is newer than the last install.
- Websites starting `HTTPS://` (any case) are accepted.
- If seeding a new database fails, the half-made file is removed so the next start tries again.
- Searching for "No organization" finds the contacts and deals without one.

## Fixes from the second review

- The API no longer allows the test client's host name, `testserver`; the tests call it as `localhost`.
- Searching for "None" finds organizations with no industry or website.
- The board matches the spec: only Won and Lost are limited, to their 100 most recent cards, and open columns show every card.
- Each funnel bar shows its number of deals under the stage name.
- The board refetches after each move settles, as the plan says, not only once a run of moves has finished.
- The not-found and load-error states use the `EmptyState` component. The plan listed `Button` and `Select` components. Instead, buttons are CSS classes (`btn`, `btn-primary`) and the select is `SearchSelect.tsx`.

## Fixes from adding the checks

- The contacts table on an organization's page sorts statuses in their own order, as the spec says. It sorted them by alphabet.
- `/deals?stage=lost` with no lost deals says so. It said there were no deals at all.
- The pipeline board takes fresh data that arrived during a drag once the drag ends. It ignored that data until the next change.
- Forms show the server's message for every field. A few fields, such as a contact's phone, lost it.
- Screen readers get the link between each search select and its list, and between more fields and their error messages.
- The keyboard test for the board waits for each key to take effect. It pressed keys faster than the board could follow, so it failed at random.
- The test that starts the whole app loads it before the test's time limit begins. Loading took 4 to 5 seconds of a 5 second limit, so it failed at random.

## Fixes from the dark mode review

- The "Go to the dashboard" button on "Page not found" keeps its Midnight text on hover, in both modes. The color for hovered links replaced it, which had been so since the MVP.
- The rail scrolls in a window too short to show all of it. The toggle had made it taller, and was cut off.
- The tooltip on the open pipeline bar shows in full, below the bar, in both modes. The bar's rounded corners had cut most of it off since the MVP. The dashboard's end-to-end test now expects all of each chart's tooltip to show.

## Fixes from CI

- Enter opens a card straight after a keyboard drop. The board ignored it for a quarter of a second, a pause meant only for the click that ends a mouse drag, so the keyboard test failed at random on slower machines. The test now presses Enter straight away.

## Still to do

- **Success criterion 8 in the MVP's intent needs a person.** Someone should use the app end to end in Chrome with DevTools open, the way a salesperson would. The automated checks above don't replace that.
