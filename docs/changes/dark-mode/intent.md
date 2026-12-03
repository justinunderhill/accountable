# Intent: dark mode

## Problem

Accountable only has a light mode, and some people prefer a dark screen.

## Proposed outcome

A dark mode with a toggle on every page, across every section. The toggle sits at the bottom of the left rail, set apart from the page links: a moon or sun icon with a short label, in the same style as the rail's other items.

## Constraints

- Light mode stays the default, and the app remembers the choice.
- Light mode looks exactly as it does today, apart from the toggle and two fixes made after the review: the "Go to the dashboard" button on "Page not found" keeps its Midnight text on hover, and the tooltip on the open pipeline bar is no longer cut off.
- Colors stay in one place, as tokens, with no scattered overrides.
- Text in dark mode meets the same contrast rules as spec.md, and they cover all text: body, muted, colored, placeholder and "Optional" text each meet 4.5:1 or better on the surface they sit on. Light mode keeps its current values.
- Dark mode uses the brand's dark surfaces: a `#04232E` page with black panels and cards.
- In dark mode, Negotiation is Sea Mist and Lost is a dim grey-blue, because Midnight barely shows on black. The other four stages keep their colors.
- Charts, dialogs and messages follow the mode too.
- No new dependencies unless the plan makes the case for one.

## Not in this change

- Following the device's own dark mode setting.
- A layout for phones.

## Success criteria

1. npm run check passes.
2. A new end-to-end test proves that the toggle works and is remembered after a reload.
3. Screenshots of the dashboard and the pipeline in both modes are saved in docs/changes/dark-mode/.
