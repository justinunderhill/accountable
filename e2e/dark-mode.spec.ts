import type { Locator, Page } from "@playwright/test";
import { expectReadableText } from "./contrast";
import { expect, test, type Api } from "./fixtures";

const LIGHT_PAGE = "rgb(240, 244, 245)";
const DARK_PAGE = "rgb(4, 35, 46)";

const toDark = (page: Page) => page.getByRole("button", { name: "Switch to dark mode" });
const toLight = (page: Page) => page.getByRole("button", { name: "Switch to light mode" });

async function expectLight(page: Page) {
  await expect(toDark(page)).toHaveText("Dark");
  await expect(page.locator("body")).toHaveCSS("background-color", LIGHT_PAGE);
}

async function expectDark(page: Page) {
  await expect(toLight(page)).toHaveText("Light");
  await expect(page.locator("body")).toHaveCSS("background-color", DARK_PAGE);
}

async function startInDarkMode(page: Page) {
  await page.goto("/");
  await toDark(page).click();
  await expectDark(page);
}

async function open(page: Page, path: string, heading: string) {
  await page.goto(path);
  await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
  // The heading of some pages shows before their data.
  await page.waitForLoadState("networkidle");
}

/** One of each kind of link, button and table row on the page, told apart by how they're styled. */
async function hoverTargets(page: Page): Promise<Locator[]> {
  const all = page.locator("a:visible, button:enabled:visible, tbody tr:visible");
  const kinds = await all.evaluateAll((elements) =>
    elements.map((element) =>
      [element.tagName, element.className, element.parentElement?.className, element.getAttribute("data-state")].join(),
    ),
  );
  return kinds.flatMap((kind, i) => (kinds.indexOf(kind) === i ? [all.nth(i)] : []));
}

/** A linked organization, contact and late deal, with every kind of timeline entry and follow-up. */
async function linkedRecords(api: Api) {
  const { today } = await api.get<{ today: string }>("/health");
  const org = await api.org({ website: "https://example.com", industry: "Retail", notes: "Two sites" });
  const contact = await api.contact({ organization_id: org.id, job_title: "Buyer", email: "buyer@example.com" });
  const deal = await api.deal({ contact_id: contact.id, organization_id: org.id, close_date: "2026-01-15" });
  await api.activity({ deal_id: deal.id, type: "note", follow_up_date: "2026-01-06" });
  await api.activity({ deal_id: deal.id, type: "call", follow_up_date: today });
  await api.activity({ deal_id: deal.id, type: "email", follow_up_date: today, done: true });
  await api.move(deal.id, "negotiation");
  return { org, contact, deal };
}

test("the toggle switches to dark mode and back, and each choice is kept after a reload", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await expectLight(page);

  await toDark(page).click();
  await expectDark(page);
  await page.reload();
  await expectDark(page);

  await toLight(page).click();
  await expectLight(page);
  await page.reload();
  await expectLight(page);
});

test("every page has the toggle, and is dark in dark mode", async ({ page, api }) => {
  const { org, contact, deal } = await linkedRecords(api);
  await startInDarkMode(page);
  for (const [path, heading] of [
    ["/", "Dashboard"],
    ["/pipeline", "Pipeline"],
    ["/deals", "Deals"],
    [`/deals/${deal.id}`, deal.name],
    ["/contacts", "Contacts"],
    [`/contacts/${contact.id}`, contact.name],
    ["/organizations", "Organizations"],
    [`/organizations/${org.id}`, org.name],
    ["/nowhere", "Page not found"],
  ]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expectDark(page);
    await expect(toLight(page)).toBeInViewport({ ratio: 1 });
  }
});

test("the toggle can be reached in a window too short for the rail", async ({ page }) => {
  await page.setViewportSize({ width: 720, height: 400 });
  await page.goto("/");
  await expect(toDark(page)).toBeVisible();
  const rail = (await page.getByRole("navigation").boundingBox())!;
  await page.mouse.move(rail.x + rail.width / 2, rail.y + 20);
  await page.mouse.wheel(0, 400);
  await expect(toDark(page)).toBeInViewport({ ratio: 1 });
});

test("a page opens dark before the app's code arrives, so light mode never flashes", async ({ page }) => {
  await startInDarkMode(page);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/src/main.tsx*", async (route) => {
    await held;
    await route.continue();
  });

  await page.reload({ waitUntil: "commit" });
  await expect(page.locator("body")).toHaveCSS("background-color", DARK_PAGE);
  await expect(page.locator("#root")).toBeEmpty();

  release();
  await expectDark(page);
});

test("a saved mode the app doesn't know means light mode", async ({ page }) => {
  await startInDarkMode(page);
  await page.evaluate(() => {
    for (const key of Object.keys(localStorage)) localStorage.setItem(key, "sepia");
  });
  await page.reload();
  await expectLight(page);
});

test("switching from the keyboard keeps what was typed and picked", async ({ page }) => {
  await page.goto("/contacts");
  const search = page.getByRole("searchbox", { name: "Search Contacts" });
  const leads = page.getByRole("tab", { name: /^Leads/ });
  await leads.click();
  await search.fill("an");
  const count = page.getByText(/^1–\d+ of \d+$/);
  const found = await count.innerText();

  for (const [toggle, key, expectMode] of [
    [toDark(page), "Enter", expectDark],
    [toLight(page), "Space", expectLight],
  ] as const) {
    await toggle.focus();
    await page.keyboard.press(key);
    await expectMode(page);
    await expect(search).toHaveValue("an");
    await expect(leads).toHaveAttribute("aria-selected", "true");
    await expect(count).toHaveText(found);
  }
});

test.describe("text is readable in dark mode", () => {
  test.beforeEach(({ page }) => startInDarkMode(page));

  test("on every page, with each kind of link, button and row hovered", async ({ page, api }) => {
    test.slow();
    const { org, contact, deal } = await linkedRecords(api);
    for (const [path, heading, includes] of [
      ["/", "Dashboard", "Won over the last 12 months"],
      ["/pipeline", "Pipeline", deal.name],
      ["/deals", "Deals", "Search deals"],
      ["/deals?stage=negotiation", "Deals", deal.name],
      ["/deals?stage=lost", "Deals", "Lost"],
      [`/deals/${deal.id}`, deal.name, "Moved from"],
      ["/contacts", "Contacts", "Customer"],
      [`/contacts/${contact.id}`, contact.name, "Overdue: Jan 6"],
      ["/organizations", "Organizations", "Cobalt Bank"],
      [`/organizations/${org.id}`, org.name, "Two sites"],
      ["/nowhere", "Page not found", "Go to the dashboard"],
    ]) {
      await test.step(path, async () => {
        await open(page, path, heading);
        await expectReadableText(page, { includes });
        for (const target of await hoverTargets(page)) {
          await target.hover();
          await expectReadableText(page, { includes });
        }
      });
    }
  });

  test("in an empty pipeline column, and under a long one", async ({ page }) => {
    await page.route("**/api/pipeline", async (route) => {
      const board = await (await route.fetch()).json();
      for (const column of board.columns) {
        if (column.stage === "new") column.deals = [];
        if (column.stage === "won") {
          const [deal] = column.deals;
          column.deals = Array.from({ length: 101 }, (_, i) => ({ ...deal, id: 1_000_000 + i, position: i }));
        }
      }
      await route.fulfill({ json: board });
    });
    await open(page, "/pipeline", "Pipeline");
    await expectReadableText(page, { includes: "Drop a deal here" });
    const more = page.getByRole("link", { name: /^Showing the 100 most recent/ });
    await more.hover();
    await expectReadableText(page, { includes: "Showing the 100 most recent" });
  });

  test("in every form, with and without errors", async ({ page, api }) => {
    const { deal } = await linkedRecords(api);
    for (const [path, heading, button, label] of [
      ["/organizations", "Organizations", "New organization", "Website"],
      ["/contacts", "Contacts", "New contact", "Job title"],
      ["/deals", "Deals", "New deal", "Close date"],
      [`/deals/${deal.id}`, deal.name, "Log activity", "When it happened"],
    ]) {
      await test.step(button, async () => {
        await open(page, path, heading);
        await page.getByRole("button", { name: button }).click();
        const form = page.getByRole("dialog", { name: button });
        await expect(form).toBeVisible();
        await expectReadableText(page, { includes: label });
        await form.getByRole("button", { name: /^(Add|Log)/ }).click();
        await expect(form.getByText(/^Enter a/).first()).toBeVisible();
        await expectReadableText(page, { includes: /^Enter a/ });
      });
    }
  });

  test("in the delete dialogs", async ({ page, api }) => {
    const { contact, deal } = await linkedRecords(api);
    await open(page, `/contacts/${contact.id}`, contact.name);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByRole("dialog").getByRole("link", { name: deal.name })).toBeVisible();
    await expectReadableText(page, { includes: "is the main contact on 1 deal" });

    await open(page, `/deals/${deal.id}`, deal.name);
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("This can't be undone.")).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).hover();
    await expectReadableText(page, { includes: "This can't be undone." });
  });

  test("in a searchable select and a chart tooltip", async ({ page }) => {
    await open(page, "/deals", "Deals");
    await page.getByRole("button", { name: "New deal" }).click();
    await page.getByRole("combobox", { name: /^Main contact/ }).click();
    await page.getByRole("listbox").getByRole("option").nth(1).hover();
    await expectReadableText(page, { includes: "Search contacts" });

    await open(page, "/", "Dashboard");
    await page.getByTestId("funnel-chart").locator(".recharts-bar-rectangle").first().hover();
    await expect(page.getByRole("tooltip")).toContainText("Reached New");
    await expectReadableText(page, { includes: "Reached New" });
  });

  test("in a saved message and an error message", async ({ page, api }) => {
    const { deal } = await linkedRecords(api);
    await open(page, `/deals/${deal.id}`, deal.name);
    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Deal saved", { exact: true })).toBeVisible();
    await expect(page.getByRole("dialog")).toBeHidden();
    await expectReadableText(page, { includes: "Deal saved" });

    // Fails inside the page, because Chrome logs a console error for a request that fails on the network.
    await page.evaluate(() => {
      window.fetch = () => Promise.reject(new TypeError("Offline"));
    });
    await page.getByRole("button", { name: "Overdue: Jan 6" }).click();
    await expect(page.getByText(/^Accountable's server isn't answering/).first()).toBeVisible();
    await expectReadableText(page, { includes: "Accountable's server isn't answering" });
  });

  test("on a hovered row and link, and on a card being dragged", async ({ page, api }) => {
    const { contact, deal } = await linkedRecords(api);
    await open(page, "/deals?stage=negotiation", "Deals");
    const row = page.getByRole("row").filter({ hasText: deal.name });
    await row.getByText("Late").hover();
    await expectReadableText(page, { includes: "Late" });
    await row.getByRole("link", { name: contact.name }).hover();
    await expectReadableText(page, { includes: contact.name });

    await open(page, "/pipeline", "Pipeline");
    const card = (await page.locator(`[data-deal-id="${deal.id}"]`).boundingBox())!;
    await page.mouse.move(card.x + 40, card.y + 30);
    await page.mouse.down();
    await page.mouse.move(card.x + 60, card.y + 50, { steps: 5 });
    await expect(page.locator(".card-overlay")).toContainText(deal.name);
    await expectReadableText(page, { includes: deal.name });
    await page.mouse.up();
  });
});
