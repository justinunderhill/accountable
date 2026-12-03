# Spec: Accountable

This file describes the whole product as it stands today: what it's for, how it behaves and how it looks. It's the authority on what Accountable does. The look follows the brand skill (`.claude/skills/brand/SKILL.md`), and the stack follows `docs/TECH_STACK.md`.

## Problem

A small business keeps track of its customers and sales in spreadsheets, inboxes and people's heads. Nobody can see at a glance which companies we deal with, who our contacts are, what's in the sales pipeline, what happened last with a customer or what needs doing next.

## The product

Accountable is a business management system: a sales CRM that will grow into a full Business OS, including ERP. Today it's a complete sales CRM for one salesperson, who uses it every day on their own computer. Think of it as a private Salesforce that does the everyday CRM essentials really well. It should feel sharp, modern and professional, and be a pleasure to use.

It has five sections:

- **Dashboard**, the landing page: how sales are going at a glance, and what needs doing next.
- **Pipeline:** the deals as cards on a board, with one column per stage.
- **Deals:** the potential sales, each with its stage, value and close date.
- **Contacts:** the people we deal with. A lead is a contact with the lead status, so there's no separate list of leads.
- **Organizations:** the companies we do business with.

It keeps four kinds of record:

- **Organization:** a company. It has many contacts and many deals.
- **Contact:** a person, who belongs to an organization and is a lead, qualified or a customer.
- **Deal:** a potential sale, with a main contact and usually an organization.
- **Activity:** a note, call or email logged on a contact or a deal, with an optional follow-up date.

### Limits

- It runs locally in Google Chrome, on a laptop or desktop screen, in light or dark mode.
- It needs no internet connection to use. Nothing loads from another site at runtime, and the fonts are served by the app itself.
- Every change is kept, through a browser refresh and a restart.
- It's built for up to a few thousand records in each table. At that size every list, the pipeline and the dashboard answer in under a second.
- Every amount is in US dollars.

Accountable doesn't have:

- sign-in, user accounts or several users
- a layout for phones
- a way to follow the device's own dark mode setting
- AI features
- email, calendar or phone integrations
- currencies other than US dollars
- reports beyond the dashboard
- tags or custom fields
- a way to change the pipeline stages
- importing or exporting data

## Data model

The database is a single SQLite file defined with SQLAlchemy Core tables in `backend/`. All writes for one user action happen in a single transaction. Times are stored in ISO 8601 format to the second, in local time. Dates are stored as `YYYY-MM-DD`.

### organizations

| Column | Type | Rules |
|---|---|---|
| id | integer | primary key |
| name | text | required, 1 to 200 characters |
| website | text | optional, must start with `http://` or `https://` in any case (the form adds `https://` if it's missing) |
| industry | text | optional, free text; the form suggests industries already in use |
| notes | text | optional |
| created_at, updated_at | datetime | set by the server |

### contacts

| Column | Type | Rules |
|---|---|---|
| id | integer | primary key |
| name | text | required, 1 to 200 characters |
| email | text | optional, valid email format |
| phone | text | optional |
| job_title | text | optional |
| organization_id | integer, nullable | foreign key to organizations, `ON DELETE SET NULL`; the API requires it on create and never lets an update clear it, so it's only empty when the organization has been deleted |
| status | text | `lead`, `qualified` or `customer`; defaults to `lead` |
| created_at, updated_at | datetime | set by the server |

### deals

| Column | Type | Rules |
|---|---|---|
| id | integer | primary key |
| name | text | required, 1 to 200 characters |
| organization_id | integer, nullable | foreign key, `ON DELETE SET NULL`; optional |
| contact_id | integer | the main contact; foreign key, `ON DELETE RESTRICT`; required |
| stage | text | `new`, `qualified`, `proposal`, `negotiation`, `won` or `lost`; defaults to `new` |
| value_cents | integer | required, 0 or more; entered and shown in whole dollars |
| probability | integer | 0 to 100 |
| close_date | date | required; the expected close date while open, and the actual date once Won or Lost |
| position | integer | the card's order within its stage column, where 0 is the top |
| created_at, updated_at | datetime | set by the server |

### activities

| Column | Type | Rules |
|---|---|---|
| id | integer | primary key |
| type | text | `note`, `call` or `email` |
| description | text | required, up to 5,000 characters |
| occurred_at | datetime | required; defaults to now in the form |
| follow_up_date | date, nullable | optional |
| done | boolean | defaults to false; only meaningful when a follow-up date is set |
| contact_id | integer, nullable | foreign key, `ON DELETE CASCADE` |
| deal_id | integer, nullable | foreign key, `ON DELETE CASCADE` |
| created_at, updated_at | datetime | set by the server |

Each activity belongs to exactly one contact or one deal, and a check constraint enforces it.

### stage_changes

| Column | Type | Rules |
|---|---|---|
| id | integer | primary key |
| deal_id | integer | foreign key, `ON DELETE CASCADE` |
| from_stage, to_stage | text | stage values |
| changed_at | datetime | set by the server |

Foreign keys are switched on for every SQLite connection (`PRAGMA foreign_keys = ON`, the only SQL string in the project). There are indexes on every foreign key, on `deals(stage, position)` and on `activities(follow_up_date, done)`.

## Business rules

### Today

"Today" is the local date of the computer the app runs on. The backend works it out, and the frontend asks for it. The browser's own clock is used only for the dashboard's greeting and the default time on a new activity.

### Stages and probability

| Stage | Usual probability | Open? |
|---|---|---|
| New | 10% | yes |
| Qualified | 25% | yes |
| Proposal | 50% | yes |
| Negotiation | 75% | yes |
| Won | 100% | no |
| Lost | 0% | no |

- A new deal takes its stage's usual probability unless one is given.
- Whenever the stage changes, by drag, by form or on the deal page, the server does the following in one transaction:
  - It records a `stage_changes` row.
  - It sets the probability to the new stage's usual figure, unless the same request also sets a probability.
  - If the new stage is Won or Lost, it sets the close date to today, unless the same request also sets a close date.
- A deal that moves out of Won or Lost keeps its close date. If that date is before today, the deal is late, which prompts the user to set a new expected date.
- Editing other fields never changes the stage, the probability or the close date by itself.
- Nothing else changes automatically. In particular, the contact's status stays as it is.
- A probability that differs from its stage's usual figure counts as **set by hand**. It's kept until the stage changes, and it's marked `*` wherever the probability shows.

### Derived figures

- **Expected revenue** of a deal = value × probability / 100.
- **Open** deals are those in New, Qualified, Proposal or Negotiation.
- **Late**: an open deal whose close date is before today.
- **Open pipeline** = the sum of values of open deals. **Expected revenue (pipeline)** = the sum of expected revenue of open deals.
- **Won in a month**: deals in Won whose close date falls in that calendar month. Revenue won is the sum of their values.
- **Follow-ups**: activities with a follow-up date that aren't done.
  - **Overdue**: the follow-up date is before today.
  - **Coming up**: the follow-up date is from today to 7 days from today, inclusive.
  - A later follow-up shows in its timeline, and reaches the dashboard once it's coming up.

### What the funnel counts

The sales funnel shows how much value reached each stage from New to Won, worked out from stage history:

- A deal counts toward every open stage up to the furthest one it has reached, either because it's there now or because its stage history includes it.
- A deal now in Won counts toward every stage, Won included.
- A Lost deal counts up to the furthest open stage it reached.

### Card order

- Each stage column is ordered by `position`.
- A move gives the target stage and the index the card was dropped at, counted after the card has been taken out of its old place. The server takes the card out of its old column, inserts it at that index in the new one, and renumbers both columns from 0 in the same transaction.
- A new deal, whether added from a column or from anywhere else, goes to the top of its stage's column. So does a deal whose stage is changed in the form or on the deal page.

### Timelines

- A deal's timeline shows its activities and its stage changes.
- A contact's timeline shows their own activities, plus the activities and stage changes of the deals where they're the main contact, each labelled with the deal's name.
- Entries are sorted newest first by when they happened, and ties are broken by id, newest first.

### Deleting

Before anything is deleted, a dialog asks first and says in plain words what will happen to the linked records. For organizations, contacts and deals, the frontend gets the counts from the server (`GET .../delete-impact`).

- **Organization:** for example, "Acme Corp will be deleted. Its 4 contacts and 3 deals will be kept, with no organization." They show "No organization" until someone edits them.
- **Contact who is the main contact on deals:**
  - The dialog says "Maria Lopez is the main contact on 2 deals. Give each deal another contact before deleting Maria Lopez." Dialog copy always repeats the name and never uses a pronoun.
  - It lists the deals as links, and the delete button is disabled.
  - The server also refuses the delete with `409` if it's attempted anyway.
- **Contact with no deals:** for example, "Maria Lopez will be deleted, along with 6 activities." The contact goes, along with their activities.
- **Deal:** for example, "Website redesign, its 5 activities and its stage history will be deleted."
- **Activity:** "This activity will be deleted."

The sentence leaves out anything the record doesn't have. Every delete is permanent: there is no undo, and the dialog says so.

## API

The API is JSON under `/api`, served by FastAPI, with request and response models in Pydantic.

- Lists return every row. Search, sort and paging happen in the browser.
- A create returns `201` and a delete returns `204`. A `PATCH` changes only the fields it sends.
- Validation errors return `422`, with a message for each field: `{"detail": "Some fields need fixing.", "errors": {"name": "Enter a name."}}`. Linking to a record that doesn't exist is also a `422`.
- A missing record returns `404`.
- The server listens on `127.0.0.1` and only answers requests addressed to `localhost` or `127.0.0.1`. Any other host gets `400`, which stops another website reading the data through DNS rebinding.

| Method and path | Purpose |
|---|---|
| `GET /api/health` | `{status, today}`. The frontend gets today's date here |
| `GET /api/organizations` | List, with counts of contacts and open deals |
| `GET /api/organizations/industries` | The industries in use, for the form's suggestions |
| `POST /api/organizations` | Create |
| `GET /api/organizations/{id}` | Detail, with its contacts and deals, open pipeline and revenue won |
| `PATCH /api/organizations/{id}` | Update |
| `DELETE /api/organizations/{id}` | Delete (contacts and deals are kept) |
| `GET /api/organizations/{id}/delete-impact` | Counts of contacts and deals |
| `GET /api/contacts` | List, with organization name |
| `POST /api/contacts`, and `GET`, `PATCH`, `DELETE /api/contacts/{id}` | As above. The detail includes the organization, deals as main contact and the timeline |
| `GET /api/contacts/{id}/delete-impact` | Blocking deals, and the activity count |
| `GET /api/deals` | List, with organization and contact names, expected revenue, `late` and `probability_by_hand` |
| `POST /api/deals`, and `GET`, `PATCH`, `DELETE /api/deals/{id}` | As above. The detail includes the timeline |
| `GET /api/deals/{id}/delete-impact` | Counts of activities and stage changes |
| `POST /api/deals/{id}/move` | Body `{stage, index}`. Moves the card and applies the stage rules |
| `POST /api/activities` | Create, with exactly one of `contact_id` or `deal_id` |
| `GET /api/activities/{id}` | One activity |
| `PATCH /api/activities/{id}` | Update, including `done`. The contact or deal it belongs to can't be changed |
| `DELETE /api/activities/{id}` | Delete |
| `GET /api/pipeline` | Every deal grouped by stage in card order, plus the totals for each column and the board |
| `GET /api/dashboard` | Every dashboard figure: today, the figures, the 12 monthly rows, the funnel rows, the open value by stage, the follow-ups and the recent activity |

**Timeline entries** have one shape for both kinds:

- `kind`: `activity` or `stage_change`
- `id` and `at`
- the activity fields, or `from_stage` and `to_stage`
- `contact` and `deal`, each an id and name, saying where the entry came from
- `organization`, an id and name, in the dashboard's recent activity only

## Screens

All screens share one layout:

- A fixed, narrow Midnight rail on the left (88px), with the Accountable mark at the top, which links to the dashboard, and then an icon with a short label for Dashboard, Pipeline, Deals, Contacts and Organizations ("Orgs"), in that order. The labels and icons are Sea Mist, and the current page is a solid Sea Green pill with Midnight text. The light and dark mode toggle sits at the bottom of the rail, set apart from the page links. The rail looks the same in both modes, apart from the toggle's icon and label. In a window too short to show all of it, the rail scrolls on its own.
- A main area with the page title, the page's main action at top right, and the content below.
- Routes: `/`, `/pipeline`, `/deals`, `/deals/:id`, `/contacts`, `/contacts/:id`, `/organizations` and `/organizations/:id`. Any other address shows "Page not found", with a button to the dashboard.
- Browser back and forward work, and every page can be refreshed or bookmarked.
- A page that can't load says so and offers "Try again". A record that doesn't exist says it may have been deleted and links back to its list.
- After any change, everything on screen is refreshed, so linked records and totals always agree.

### Light and dark mode

- Accountable starts in light mode, whatever the device's own setting.
- The toggle has an icon above a short label, in the same style as the page links, and names the mode it switches to: a moon and "Dark" in light mode, and a sun and "Light" in dark mode. Screen readers hear "Switch to dark mode" or "Switch to light mode".
- One click, or Enter or Space from the keyboard, switches everything on screen straight away, with no reload. Nothing typed, filtered or scrolled is lost.
- The choice is kept in the browser, so it survives a refresh and a restart, and `npm run seed` doesn't change it. Another browser starts in light mode.
- A page opens in the remembered mode from the first paint, with no flash of the other one.
- Everything follows the mode: every page, chart, dialog, menu and message, and the parts Chrome draws itself, such as date pickers, select lists, checkboxes and scrollbars.

### Tables (Organizations, Contacts, Deals)

Each table has:

- A search box that filters as you type, across the text columns shown, ignoring case. It also finds the text shown for an empty value, such as "No organization".
- Columns sorted by clicking a heading, which cycles through ascending, descending and back to the default order. An arrow shows the current sort. Stages and statuses sort in their own order, and empty values go last.
- 50 rows to a page, with page controls and a count, such as "1–50 of 312". A new search, sort or filter goes back to the first page, and a save or delete stays on the current one.
- An add button at top right ("New organization", "New contact" or "New deal") that opens a form in a dialog.
- On each row, a click opens the record's page, and an edit button and a delete button act on that row without opening it.
- An empty state with a short line and the add button, and a different line, with a "Clear search" button, when a search finds nothing.

The columns, with the default sort marked:

- **Organizations:** Name (default, A–Z), Industry, Website, Contacts, Open deals.
- **Contacts:** Name (default, A–Z), Organization ("No organization" in muted text when there is none), Job title, Email, Phone, Status (badge).
  - Above the table are status tabs: All, Leads, Qualified and Customers, each with its count. They combine with search.
- **Deals:** Name, Organization, Contact, Stage (badge), Value (USD), Probability, Expected (USD), Close date (default, soonest first).
  - A late deal shows a Raspberry "Late" badge next to its close date, and the date is in Raspberry text.
  - `/deals?stage=won`, or any other stage, shows that stage only, with a note saying so and a link to show every deal.

### Forms

Each form opens in a dialog, with the first field focused. Enter saves, Escape cancels, and nothing is lost if validation fails. Each error message shows next to its field. Searchable selects show the first 50 matches.

- **Organization:** name, website, industry (with suggestions), notes.
- **Contact:** name, organization (searchable select, required), job title, status, email, phone.
- **Deal:**
  - Fields: name, main contact (searchable select, required), organization (searchable select, can be cleared), stage, close date, value, probability.
  - Picking a contact fills in the organization from the contact's organization, and it can then be changed or cleared.
  - Picking a new stage resets the probability to that stage's usual figure, and picking Won or Lost also sets the close date to today. Both can be changed before saving.
  - A new deal's close date starts at 30 days from today, or at today if it opens at Won or Lost.
  - When it opens from a column on the pipeline, the stage is already set. When it opens from a contact's or organization's page, so are they.
- **Activity:** type (a three-way toggle: Note, Call, Email), description, when it happened (date and time, defaulting to now), follow-up date (optional). When editing, a "Done" checkbox appears if there is a follow-up date.

A short message confirms each save or delete, such as "Deal saved". It sits at the bottom of the screen and goes after 4 seconds. Errors stay until dismissed.

### Organization page

- A header panel with the name, industry, the website as an external link, notes, and the Edit and Delete buttons.
- Two figure tiles: open pipeline and revenue won (all time) for this organization, each with its number of deals.
- A Contacts panel, a compact table with a "New contact" button that pre-fills this organization.
- A Deals panel, a compact table with a "New deal" button that pre-fills this organization.

Compact tables can be sorted, but have no search, paging or row buttons.

### Contact page

- A header panel with the name, status badge, job title, organization as a link (or "No organization"), email as a `mailto:` link, phone, and Edit and Delete.
- A Deals panel listing the deals where this person is the main contact, with stage, value and a Late badge if late, and a "New deal" button that pre-fills this contact and their organization.
- A Timeline panel, with a "Log activity" button at its top and the entries newest first. Entries from the contact's deals are labelled with the deal's name as a link.

### Deal page

- A header panel with the name, stage badge, a Late badge if late, links to the organization and the main contact, and Edit and Delete.
- Figures: value, probability, expected revenue and close date (labelled "Closed" once Won or Lost).
- A stage control: the six stages as a row of segments. Clicking one moves the deal, with the same effect as dragging it to the top of that column.
- A Timeline panel with "Log activity" and the entries newest first.

### Timeline entries

- **Activity:** a type icon (note, phone or envelope), the description, and when it happened, such as "Nov 19, 2026, 2:30 PM".
  - If the activity has a follow-up, it shows a chip: "Follow up Nov 24" in Cerulean, "Overdue: Nov 18" in Raspberry, or "Done" in grey with a tick. The chip can be clicked to mark it done or not done.
  - Edit and delete appear on hover and on keyboard focus.
- **Stage change:** an arrow icon tinted with the new stage's color and "Moved from Proposal to Negotiation", with the time. Stage changes can't be edited or deleted.

### Pipeline

- A header with the page title and a short hint ("Drag a card to change its stage, or to move it up or down its column."), a panel with the board's open totals (open pipeline, expected revenue and number of open deals, with the note "Won and Lost aren't counted"), and a "New deal" button.
- Six columns side by side, in stage order, each on a faintly tinted surface, filling the height of the window and scrolling on its own. All six fit at 1440px wide; the board scrolls sideways if the window is narrower.
- **Column header:** a stage-color dot and the name, the number of cards, the total value and the expected revenue, plus a "+" button that opens the deal form at that stage.
- **Card:**
  - The deal's name, the organization (or "No organization"), the value in JetBrains Mono with the probability beside it, the contact with their initials, and the close date as month and day.
  - A late card has a Raspberry "Late" badge next to its probability, and its date in Raspberry text. Won cards show the value in Sea Green text, and Lost cards are muted.
  - Clicking a card opens the deal page. Dragging it moves it.
- **How many cards show:** the open columns show every card. Won and Lost, which grow with every closed deal, show their 100 most recent by close date, kept in card order, with a link to the deals table filtered to that stage. Column totals always count every card.
- **Drag and drop:**
  - A card can be dropped at any point in any column, and a placeholder shows where it will land. It stays where it was dropped.
  - The board and column totals update straight away, before the server replies.
  - Moves are sent to the server one at a time, in order. If one fails, the board goes back to the last state the server confirmed and an error message shows.
  - With the keyboard, Space picks a card up, the arrow keys move it, Space drops it, Escape cancels and Enter opens the deal. Each step is announced to screen readers.
- Moving a card to another column shows a short message: "Website redesign moved to Proposal.", or for Won and Lost, "Website redesign marked as won. Close date set to Nov 21, 2026."

### Dashboard

The dashboard has two columns: the main column, and a "Your day" column on the right (360px) that stays in view as the main column scrolls. Only the dashboard has the "Your day" column. Every figure comes from the same rules as the rest of the app, so the dashboard always matches the tables.

The main column opens with the page title, a greeting line in Instrument Serif, such as "Good morning. Here's where sales stand on Saturday, November 21.", and the "New deal" button, then the following panels, top to bottom:

1. **Figures:** one panel split into three:
   - Open pipeline: value, number of deals, and a thin segmented bar of the open value by stage.
   - Expected revenue: value.
   - Won in the last 12 months: value, number of deals, and the amount won so far this month.
2. **Won over the last 12 months:** one panel with two charts side by side, covering the last 12 calendar months including this one. A month with nothing won shows 0.
   - Revenue won: a line chart, with one point per month. A tooltip gives the month, the revenue and the number of deals.
   - Deals won: a bar chart, with one bar per month.
3. **Sales funnel** and **Open pipeline by stage**, in two panels side by side:
   - The funnel has horizontal bars from New down to Won. Each bar shows the value that reached that stage, with its number of deals and the percentage of New's value that got this far. Bars use the stage colors.
   - The open pipeline is one stacked horizontal bar of the open value in each of the four open stages, with a legend giving each stage's value and number of deals, and a link to the board.

The "Your day" column holds:

1. **Follow-ups:**
   - Two count tiles at the top: overdue (pale Raspberry) and the next 7 days (pale Cerulean).
   - Then two groups, Overdue first, sorted by date. Each item shows the date, the description, and the contact or deal as a link. A group shows its first 5 items, with a button to show the rest.
   - A checkbox marks an item done, and the item leaves the list with a short fade.
   - Empty state: "Nothing due in the next 7 days."
2. **Recent activity:** the latest 10 timeline entries across all contacts and deals, including stage changes, each linking to its contact or deal and naming the organization. The time sits on its own line under each entry.

## Design

The look follows the brand skill. The design came from mockup C, Command (`docs/mockups/c-command.html`), one of three in `docs/mockups/`. The mockups are kept for reference, and show light mode only. New screens follow the rail, type, panels and spacing described here.

### Tokens

These are defined once as CSS custom properties, in `frontend/src/styles/tokens.css`, with a light and a dark value where the two differ. Every color in the app comes from this file, including the ones in charts and stage marks, and no component has its own dark mode rules.

These change with the mode:

| Token | Light | Dark | Use |
|---|---|---|---|
| `--page` | `#F0F4F5` | `#04232E` | page background, and inset areas inside panels |
| `--panel` | `#FFFFFF` | `#000000` | panels, cards, dialogs, form fields |
| `--raised` | `#FFFFFF` | `#073B4C` Midnight | menus, chart tooltips, the selected tab or segment, a card being dragged |
| `--ink` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | body text, headings |
| `--ink-muted` | Midnight at 65% | Sea Mist at 75% | secondary text, "No organization" |
| `--ink-faint` | Midnight at 45% | Sea Mist at 65% | "Optional" labels, the prompt in an empty searchable select, and the line in an empty pipeline column |
| `--placeholder` | `#757575` | Sea Mist at 65% | placeholders in text fields and search boxes |
| `--sea-green-ink` | `#047A5B` | `#5BE7C4` | Sea Green text |
| `--marigold-ink` | `#8A5A00` | `#FFD27A` | Marigold text |
| `--coral-ink` | `#B4441F` | `#FBB49D` | Coral text |
| `--cerulean-ink` | `#0B6E8F` | `#6CC7E6` | links, Cerulean text |
| `--link-hover` | `#118AB2` Cerulean | `#9ADBF0` | links on hover |
| `--raspberry-ink` | `#C8234F` | `#FF9DB2` | Raspberry text |
| `--stage-negotiation` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | Negotiation |
| `--stage-lost` | `#CDD8DB` Sea Mist | `#5F7C87` | Lost |
| `--message` | `#073B4C` Midnight | `#CDD8DB` Sea Mist | the fill of short messages, such as "Deal saved" |
| `--message-ink` | `#FFFFFF` | `#073B4C` Midnight | text on short messages |
| `--divider` | `#CDD8DB` Sea Mist | `#2F4A54` | dividers inside panels, field borders, chart axis lines |
| `--line` | `#E3EAEC` | `#16303A` | chart gridlines, and dividers on the dashboard |

These are the same in both modes:

| Token | Value | Use |
|---|---|---|
| `--sea-green` | `#06D6A0` | primary buttons (Midnight text), Won, chart series |
| `--marigold` | `#FFC145` | Qualified, chart series |
| `--coral` | `#F78C6B` | Proposal, chart series |
| `--cerulean` | `#118AB2` | New, information, focus rings |
| `--raspberry` | `#EF476F` | late, overdue, delete |
| `--danger` | `#C8234F` | the fill of delete buttons and error messages (white text in both modes) |
| `--midnight` | `#073B4C` | the rail, and text on Sea Green |
| `--sea-mist` | `#CDD8DB` | text and icons on the rail |

The file also holds the hover shades, the faint tints (Midnight in light mode, Sea Mist in dark mode), the pale tints behind badges and icons, the shade behind dialogs, the shadows, the corner radii and the three font stacks.

### Color and contrast

- Each stage has its own color, chosen by meaning: New is Cerulean, Qualified is Marigold, Proposal is Coral, Negotiation is Midnight, Won is Sea Green and Lost is Sea Mist. In dark mode, Negotiation is Sea Mist and Lost is a dim grey-blue, because Midnight barely shows on black. The other four are the same in both modes.
- Contact statuses are Cerulean for a lead, Marigold for qualified and Sea Green for a customer.
- Raspberry is kept for things that need attention: late deals, overdue follow-ups, deletes and errors.
- Colored text uses the `-ink` shades. In light mode they're darker than the brand colors, which are too bright for small text on white, and each meets 4.5:1 or better on white. In dark mode they're lighter.
- In dark mode, all text meets 4.5:1 or better on the surface it sits on: body, muted, colored, placeholder and "Optional" text, on the page, panels, pipeline columns, menus, badges and hover tints. Disabled controls are the exception, and are faded in both modes.
- Badges use a pale tint of the color over the surface, with the matching ink-colored text. Negotiation and Lost badges use `--ink` text.

### Type

- Instrument Sans for everything except as noted below. Page titles are 28px semibold, panel titles 16px semibold, and body text 14–15px.
- Instrument Serif only for the line under the Dashboard and Pipeline titles, and for empty-state lines.
- JetBrains Mono for money, percentages, counts in figure tiles, dates in tables, phone numbers and times. It uses tabular figures, and numbers are right-aligned in tables.

### Money

Amounts are shown in whole dollars, such as `$12,500`. Chart axes and labels shorten them, as in `$40k` or `$1.2M`, and so do dashboard tiles from $100 million, with the full figure in a tooltip. Table headings that hold money say `(USD)`.

### Surfaces and shape

- Panels and cards are white on the `#F0F4F5` page in light mode, and black on the `#04232E` page in dark mode. They're rounded at 12px for panels and 10px for cards, with no outline.
- In light mode, a very soft shadow separates panels from the page, and a stronger shadow marks a dragged card. Shadows hardly show in dark mode, so the surface color does that work: black panels on the page, and Midnight for whatever floats above a panel, such as a menu, a tooltip or a dragged card.
- The page behind a dialog is covered by a see-through Midnight shade. It's stronger in dark mode, at 70%, so the edge of a black dialog shows.
- No borders on a single edge of a panel, no rule across the top of the page, and no gradient fills. The revenue line has a light fill under it, at low opacity and in a single color.
- Inside a panel, table rows are separated by `--divider` lines that are 1px and full-width. A row is highlighted on hover with a faint tint.
- Focus rings are 2px Cerulean on every interactive element, or Sea Green on the rail, including the toggle.

### Charts

- Revenue won is a Sea Green line with dots. Deals won are Marigold bars. The funnel and stage visuals use the stage colors.
- Some stage colors are close to each other or faint on a panel, so color is never the only way to tell stages apart. Every stage mark carries its stage name as a text label or in a legend, and segments are separated by a 2px gap in the panel color.
- Every chart has a hover tooltip with the exact figure, except the thin bar in the figures panel, which repeats the full one below it. Tooltips use `--raised` with `--ink` text.
- Axis lines are `--divider` and gridlines `--line`, with labels in `--ink-muted`.

### Tone

Copy is plain business English, with short labels and no exclamation marks, for example:

- "New deal", "Log activity", "Mark as done", "No organization".
- "Nothing here yet. Add your first contact."

## Libraries

- **Routing:** React Router.
- **Server data:** TanStack Query, for caching and for refetching after changes.
- **Tables:** TanStack Table, for sorting, filtering and paging.
- **Charts:** Recharts.
- **Drag and drop:** dnd-kit (`@dnd-kit/core` and `@dnd-kit/sortable`), with multiple containers and the keyboard sensor.
- **Dialogs, popovers, toggles and toasts:** Radix UI primitives, styled with the tokens above.
- **Searchable selects:** cmdk inside a Radix popover. Short lists, such as stage and status, use the browser's own select.
- **Forms:** React Hook Form with Zod.
- **Dates:** date-fns.
- **Icons:** Lucide.
- **Fonts:** `@fontsource/instrument-sans`, `@fontsource/instrument-serif` and `@fontsource/jetbrains-mono`.
- **Backend:** FastAPI, Uvicorn, SQLAlchemy Core and Pydantic.

## Sample data

Accountable comes with realistic sample data, so every screen looks alive the first time it starts. The seed lives in `backend/app/seed.py` and is deterministic, using a fixed random seed. Every date is set relative to the day it runs, so the dashboard always looks current after a seed. It looks like the CRM of a B2B software and services company.

- **Organizations:** 25, across technology, finance, healthcare, retail, manufacturing, logistics and education, each with a website and short notes. Two of them have no deals.
- **Contacts:** 80, 1 to 5 per organization, with plausible job titles. Statuses are roughly 40% leads, 25% qualified and 35% customers.
- **Deals:** 67, valued from $5,000 to $150,000 in round-ish figures, such as "Data platform migration" or "Annual support renewal":
  - 30 open, across all four open stages, with close dates over the next 4 months. Five of them are late.
  - 25 won, spread over the past 12 months so that every month has at least one, with an upward trend.
  - 12 lost.
  - Every deal beyond New has stage history that fits its stage. A Lost deal, for example, shows the stages it went through before Lost.
  - Four deals have a probability set by hand.
- **Activities:** 250, as notes, calls and emails, written as realistic one-liners. 15 have follow-ups that are coming up, 6 are overdue, 4 are due later and 10 are already done.

`npm run seed` drops the tables, recreates them and loads the sample data in one transaction, so it works while the app is running. The backend also creates and seeds the database on startup when the file doesn't exist. If that fails, it removes the half-made file, so the next start tries again.

## Running it

- **Prerequisites:** Node 24 or later, uv and Google Chrome. The first run needs the internet to install packages.
- **`npm run dev`** is the one command to start Accountable, on Mac, Linux and Windows. It's a Node script, `scripts/dev.mjs`, with no dependencies of its own, so it runs before anything is installed. It:
  - Installs anything missing, or changed since the last install.
  - Starts the API on port 8000 (`ACCOUNTABLE_API_PORT`) and the frontend on port 5173 (`ACCOUNTABLE_WEB_PORT`). Vite forwards `/api` to the backend.
  - Prints the address to open: http://localhost:5173.
  - Stops both on Ctrl+C.
- **`npm run seed`** resets the data to the sample data.
- **`npm test`** runs every test suite.
- **`npm run check`** runs every check on the code, including `npm test`. `npm run check:quick` skips the end-to-end tests, and `npm run format` fixes the formatting.
- **The database file** is `data/accountable.db`, which git ignores. `ACCOUNTABLE_DB_PATH` can point it elsewhere.

## Testing

The tests use their own database, set through `ACCOUNTABLE_DB_PATH` to a temporary file, and the end-to-end tests use their own ports, so running them never touches the user's data.

- **Backend (pytest):**
  - Each stage rule: probability on move, keeping a probability set by hand, the close date on Won and Lost, and the stage-change rows.
  - Card ordering on moves within and between columns.
  - The three delete rules, including the `409` for a contact on deals.
  - The exactly-one-link rule for activities.
  - Every dashboard figure, against a small known dataset with a fixed "today", and the funnel counting.
  - Validation errors, and requests addressed to another host.
  - That the seed is complete, and that data survives a restart.
  - Speed with a few thousand records in each table.
- **Frontend (Vitest):** money and date formatting, late and overdue logic, the deal form's stage defaults, table search and sort, the delete dialog's sentences, the board's optimistic totals, the light and dark mode toggle, and that no color is written out outside `tokens.css`.
- **End to end (Playwright Test, installed Chrome):**
  - Starting on the dashboard with sample data.
  - Adding, finding, sorting, editing and deleting each kind of record, and refreshing to check each change has persisted.
  - The status filter.
  - Linked records on each page.
  - Dragging between and within columns, then refreshing.
  - Adding a deal from a column.
  - Winning a deal and checking the dashboard.
  - Logging an activity and a follow-up, and marking it done.
  - Resetting to the sample data.
  - Starting in light mode, switching to dark mode, and finding it still on after a reload.
  - Measuring the contrast of the text on every page, form, dialog, menu and message in dark mode, and on each page with each kind of link, button and table row hovered.
  - Every e2e test also fails on any browser console error or unexpected failed API request.

Passing tests aren't enough on their own. Before a change is called done, someone uses it in a real browser, the way a salesperson would, checking each screen by eye with no errors in the console.
