# Plan: dark mode

This is how we build the dark mode that `intent.md` asks for and `docs/spec.md` describes.

**The approach:** the `<html>` element carries `data-color-mode="dark"` in dark mode, and nothing in light mode. `tokens.css` gives the dark values in one block under that attribute. Everything else reads its colors from tokens with `var()`, so changing the attribute repaints the whole app, charts included, without React rendering anything again.

There are no new dependencies and no backend changes.

## Files that change

### New

| File | What it holds |
|---|---|
| `frontend/src/lib/colorMode.ts` | The `ColorMode` type, reading the current mode from `<html>`, and setting it: change the attribute, then save the choice in `localStorage` |
| `frontend/src/lib/colorMode.test.ts` | See Proof |
| `frontend/src/components/layout/ModeToggle.tsx` | The button at the bottom of the rail: a moon and "Dark", or a sun and "Light" |
| `frontend/src/components/layout/ModeToggle.test.tsx` | See Proof |
| `frontend/src/styles/colors.test.ts` | See Proof |
| `e2e/dark-mode.spec.ts` | See Proof |
| `docs/changes/dark-mode/*.png` | `dashboard-light.png`, `dashboard-dark.png`, `pipeline-light.png` and `pipeline-dark.png` |

### Changed

| File | What changes |
|---|---|
| `frontend/src/styles/tokens.css` | The tokens the spec adds, plus one for each tint, shade and shadow now written out in other files. Then the dark block, which also sets `color-scheme: dark` so that Chrome's own controls follow |
| `frontend/src/styles/global.css` | 66 lines with a written-out color use a token instead. Uses of `--ink`, `--sea-mist`, `--cerulean` and `--raspberry-ink` that do a second job move to the spec's new tokens. Adds the toggle's styles, shared with the rail's links, and a placeholder rule |
| `frontend/src/lib/stages.ts` | Each stage's `color` becomes a token, such as `var(--stage-negotiation)`. The badges, dots, charts and timeline icons already read it from here |
| `frontend/src/components/charts/ChartTooltip.tsx`, `DealsWonBars.tsx`, `Funnel.tsx`, `RevenueLine.tsx`, `StageBar.tsx` | 15 lines with a written-out color use tokens. Comments that say "white" are corrected |
| `frontend/src/components/layout/Rail.tsx` | Shows the toggle after the page links, outside the `nav` |
| `frontend/index.html` | A short script in the head that applies the saved mode, then links to the two stylesheets |
| `frontend/src/main.tsx` | No longer imports the two stylesheets, because `index.html` links them |
| `frontend/src/lib/stages.test.ts` | Expects the stage tokens in place of hex values |
| `docs/spec.md` | The `--placeholder` token, already added (see Risks). Any dark value that Phase 3 has to change |
| `docs/STATUS.md` | What's done |

## Order of work

Each phase ends with `npm run check` passing and is a commit point. The toggle comes after the dark colors, so nobody can switch to a half-finished dark mode.

### Phase 1: Record light mode as it is today

Do this before any code changes.

- Write a temporary Playwright config and spec in `tmp/light-baseline/`, which git ignores. It uses its own ports, a copy of a freshly seeded database and a fixed browser clock.
- Take screenshots at 1440 by 900 of:
  - all eight routes, and "Page not found"
  - the four forms, a form with errors, and both kinds of delete dialog
  - an open searchable select, a chart tooltip, a saved message and an error message
  - a hovered table row, link and button, and a card being dragged

**Done when:** a second run against the same code matches the first with no pixels different.

### Phase 2: Move every color into tokens

Light mode only, with no visible change.

- Add the spec's new tokens with their light values.
- Add a token for each remaining written-out color, named for its job, such as the row hover, the segment track or the count pill. Keep each value exactly as it is, even where two are nearly the same.
- Split the tokens that do two jobs:
  - `--ink` as a fill, or as text on Sea Green, becomes `--midnight`, or `--message` on messages.
  - `--sea-mist` as a line or border becomes `--divider`.
  - `--cerulean` as link hover text becomes `--link-hover`.
  - `--raspberry-ink` as a fill becomes `--danger`.
- Sort the 16 uses of `#fff` by job: `--panel`, `--raised`, `--message-ink`, or white text on `--danger`.
- Mix the stage tint on timeline icons with `--panel` in place of `white`.
- Use tokens in `stages.ts` and the charts.
- Write `colors.test.ts` and update `stages.test.ts`.

**Done when:** every Phase 1 screenshot matches with no pixels different, and `colors.test.ts` passes.

### Phase 3: Dark colors

There's still no toggle. Turn dark mode on by setting the attribute in DevTools.

- Add the dark block to `tokens.css`, with the spec's values and `color-scheme: dark`.
- Choose dark values for the tints, shadows and dialog shade that the spec describes without giving a number.
- Write the contrast test in `e2e/dark-mode.spec.ts`, setting the attribute directly for now, and adjust the new values until it passes. If one of the spec's own values has to change, change it in `docs/spec.md` too and say so.
- Look at each Phase 1 screen in dark mode.

**Done when:** the contrast test passes on every screen it covers, and the light screenshots still match.

### Phase 4: The toggle, and remembering the choice

- Write `colorMode.ts` and `ModeToggle.tsx` with their unit tests, and add the toggle to the rail.
- In `index.html`, add the script that reads the saved choice and sets the attribute. Only the saved value `dark` turns dark mode on. Anything else, or storage that can't be read, means light mode.
- Link the two stylesheets from `index.html` after that script, so the first paint has the right colors.
- Write the remaining end-to-end tests, and have the contrast test switch modes with the toggle.

**Done when:** the end-to-end tests pass, and the light screenshots match with only the toggle's area masked.

### Phase 5: Check by eye and finish

- Use the app in Chrome in dark mode, the way a salesperson would, with DevTools open: every page, form and dialog, a drag, the date picker, the select lists and the scrollbars. Switch modes on each page.
- Save the four screenshots in `docs/changes/dark-mode/`, at 1440 by 900, from sample data in a temporary database so that nobody's real data is in them.
- Check `docs/spec.md` against what was built, update `docs/STATUS.md` and delete `tmp/light-baseline/`.

**Done when:** all three success criteria in `intent.md` are met, and the console shows no errors.

## Risks

- **Light mode changes by accident.** Phase 2 touches about 90 lines of color. The pixel comparison catches this, and it's why Phase 1 comes first. The sample data moves with the date, so if the work runs past midnight, take the baseline again from the commit before Phase 2.
- **A mistyped token fails silently.** Chrome ignores a `var()` it can't find, with no error. `colors.test.ts` checks that every token in use is defined.
- **The wrong mode flashes on load.** Today the styles arrive with the JavaScript, so Chrome paints a white page first. The script and the linked stylesheets in `index.html` fix that. Vite's dev server does serve a linked stylesheet as plain CSS, which I checked. The test for this holds the JavaScript back and looks at the page's color.
- **Placeholders have no color of their own today.** Text fields use Chrome's own grey, `#757575`, in both modes. That grey is about 3.5:1 on the search box inside a dark menu, which is too low. The spec now has a `--placeholder` token: `#757575` in light mode, so nothing changes, and Sea Mist at 65% in dark mode.
- **Some tints can't be reused as they are.** The Lost badge is Sea Mist at 55%, which would put Sea Mist text at about 3:1 in dark mode. It needs its own dark value, and the Negotiation and Lost badges still have to look different from each other. The contrast test covers the first point, and the check by eye covers the second.
- **Black on black.** Shadows hardly show in dark mode, so dialogs, menus, tooltips and dragged cards depend on `--raised` and the dialog shade to stand out. Contrast tests don't measure that, so it's checked by eye in Phases 3 and 5.
- **The storage key is written in two places.** The script in `index.html` runs before any module loads, so it can't import the key from `colorMode.ts`. If the two ever differ, the reload test fails.
- **Storage can be blocked or full.** Saving then fails, but the switch still works until the page is reloaded.

## Proof

### Success criteria

| Criterion | Proof |
|---|---|
| 1. `npm run check` passes | Run at the end of every phase, and in CI |
| 2. The toggle works and is remembered after a reload | The first end-to-end test below |
| 3. Screenshots in both modes | The four files in `docs/changes/dark-mode/` |

### Unit tests (Vitest)

- **`colorMode.test.ts`**
  - The mode is light when nothing has been set.
  - Setting dark, then light, changes the page and saves the choice each time.
  - The mode still changes when saving fails.
- **`ModeToggle.test.tsx`**
  - In light mode it shows "Dark" and is named "Switch to dark mode". In dark mode it shows "Light" and is named "Switch to light mode".
  - A click switches the mode and the label, and so do Enter and Space.
- **`colors.test.ts`**
  - No color is written out in `global.css`, or in any component or `lib` file. They're only in `tokens.css`.
  - Every token in use is defined in `tokens.css`, and every token in the dark block has a light value.
- **`stages.test.ts`** (changed)
  - Each stage has its own color token, in the spec's order.

The existing tests for the rail, badges and charts stay as they are and still pass.

### End-to-end tests (Playwright, `e2e/dark-mode.spec.ts`)

- **The toggle works and is remembered.** With the device set to dark, the app still starts in light mode. Clicking the toggle turns the page dark, and it's still dark after a reload. Switching back to light is remembered too.
- **Every page has it.** The toggle shows and the page is dark on all eight routes and on "Page not found".
- **No flash.** With dark mode saved and the app's JavaScript held back, the page background is already `#04232E`.
- **An unknown saved value means light mode.**
- **Switching keeps your place.** On Contacts, with a search typed and a status tab picked, switching from the keyboard keeps both.
- **Text is readable in dark mode.** On each screen, the test reads every visible piece of text, works out the color behind it and expects at least 4.5:1. It includes placeholders and chart labels, and leaves out disabled controls. It covers:
  - all eight routes and "Page not found"
  - the four forms, a form with errors and both kinds of delete dialog
  - an open searchable select and a chart tooltip
  - a saved message and an error message
  - a hovered row and link, and a card being dragged

The existing end-to-end tests run in light mode and don't change. Like them, the new tests fail on any console error.

### Checks that aren't kept as tests

- **Light mode is unchanged:** the Phase 1 screenshots match with no pixels different after Phases 2 and 3, and with only the toggle's area masked after Phase 4. They aren't committed, because fonts are drawn differently on Windows and on the Linux machine that runs CI.
- **Someone has looked at it:** Phase 5's walk through the app in Chrome, in dark mode, with no errors in the console.
