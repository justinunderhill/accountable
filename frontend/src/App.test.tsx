import { act, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { App } from "./App";
import { aContact, aDeal, anOrganization, TODAY } from "./test/data";
import { fakeApi } from "./test/render";

const STAGES = ["new", "qualified", "proposal", "negotiation", "won", "lost"];

const ROUTES = {
  "GET /api/health": () => ({ status: "ok", today: TODAY }),
  "GET /api/deals": () => [aDeal()],
  "GET /api/contacts": () => [aContact()],
  "GET /api/organizations": () => [anOrganization()],
  "GET /api/organizations/industries": () => [],
  "GET /api/pipeline": () => ({
    columns: STAGES.map((stage) => ({ stage, count: 0, total_cents: 0, expected_cents: 0, deals: [] })),
    totals: { open_cents: 0, expected_cents: 0, open_count: 0 },
  }),
  "GET /api/deals/5": () => ({ ...aDeal(), timeline: [] }),
  "GET /api/contacts/1": () => ({ ...aContact(), organization: null, deals: [], timeline: [] }),
  "GET /api/organizations/10": () => ({
    ...anOrganization(),
    contacts: [],
    deals: [],
    open_pipeline_cents: 0,
    won_cents: 0,
  }),
  "GET /api/deals/999": () => [404, { detail: "Deal not found." }],
};

/** Open the app at an address, as if it were typed into the browser. */
function openAt(path: string) {
  act(() => {
    window.history.pushState(null, "", path);
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  render(<App />);
}

describe("App", () => {
  let calls: ReturnType<typeof fakeApi>;
  beforeEach(() => {
    calls = fakeApi(ROUTES);
  });

  it.each([
    ["/pipeline", "Pipeline"],
    ["/deals", "Deals"],
    ["/deals/5", "Store refit"],
    ["/contacts", "Contacts"],
    ["/contacts/1", "Maria Lopez"],
    ["/organizations", "Organizations"],
    ["/organizations/10", "Acme Corp"],
    ["/no-such-page", "Page not found"],
  ])("opens %s on its own page", async (path, title) => {
    openAt(path);
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
  });

  it("leads back to the dashboard from an unknown address", async () => {
    openAt("/no-such-page");
    expect(await screen.findByRole("link", { name: "Go to the dashboard" })).toHaveAttribute("href", "/");
  });

  it("moves between sections from the rail, marking the current one", async () => {
    const user = userEvent.setup();
    openAt("/deals");
    const nav = within(screen.getByRole("navigation", { name: "Main" }));
    expect(nav.getAllByRole("link").map((link) => link.textContent)).toEqual([
      "Dashboard",
      "Pipeline",
      "Deals",
      "Contacts",
      "Orgs",
    ]);
    expect(nav.getByRole("link", { name: "Deals" })).toHaveAttribute("aria-current", "page");

    await user.click(nav.getByRole("link", { name: "Contacts" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Contacts" })).toBeInTheDocument();
    expect(nav.getByRole("link", { name: "Contacts" })).toHaveAttribute("aria-current", "page");
    expect(nav.getByRole("link", { name: "Deals" })).not.toHaveAttribute("aria-current");
  });

  it("asks only once for a record that doesn't exist", async () => {
    openAt("/deals/999");
    expect(await screen.findByText("This deal doesn't exist. It may have been deleted.")).toBeInTheDocument();
    expect(calls.filter((c) => c.path === "/api/deals/999")).toHaveLength(1);
  });
});
