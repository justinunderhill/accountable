import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Dashboard as DashboardData, FollowUp } from "../api/types";
import { aStageChange, aTimelineActivity, TODAY } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { Dashboard } from "./Dashboard";

const CHART = { width: 600, height: 240 };

const MONTHS = [
  "2025-12",
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
  "2026-06",
  "2026-07",
  "2026-08",
  "2026-09",
  "2026-10",
  "2026-11",
].map((month) => ({ month, revenue_cents: 4_000_000, deals: 2 }));

function aFollowUp(fields: Partial<FollowUp> = {}): FollowUp {
  return {
    id: 300,
    type: "call",
    description: "Ring about the contract",
    occurred_at: "2026-11-10T09:00:00",
    follow_up_date: "2026-11-18",
    contact: { id: 1, name: "Maria Lopez" },
    deal: null,
    ...fields,
  };
}

function aDashboard(fields: Partial<DashboardData> = {}): DashboardData {
  return {
    today: TODAY,
    figures: {
      open_pipeline_cents: 10_000_000,
      open_count: 4,
      expected_cents: 3_500_000,
      won_12m_cents: 48_000_000,
      won_12m_count: 24,
      won_this_month_cents: 4_000_000,
      won_this_month_count: 2,
      overdue_count: 1,
      coming_up_count: 1,
    },
    months: MONTHS,
    funnel: [
      { stage: "new", value_cents: 58_000_000, count: 28, percent_of_new: 100 },
      { stage: "qualified", value_cents: 50_000_000, count: 25, percent_of_new: 86 },
      { stage: "proposal", value_cents: 49_000_000, count: 24, percent_of_new: 84 },
      { stage: "negotiation", value_cents: 48_500_000, count: 24, percent_of_new: 83 },
      { stage: "won", value_cents: 48_000_000, count: 24, percent_of_new: 82 },
    ],
    open_by_stage: [
      { stage: "new", value_cents: 5_000_000, count: 1 },
      { stage: "qualified", value_cents: 2_500_000, count: 1 },
      { stage: "proposal", value_cents: 1_500_000, count: 1 },
      { stage: "negotiation", value_cents: 1_000_000, count: 1 },
    ],
    follow_ups: {
      overdue: [aFollowUp()],
      coming_up: [
        aFollowUp({
          id: 301,
          description: "Send the new quote",
          follow_up_date: "2026-11-24",
          contact: null,
          deal: { id: 5, name: "Store refit" },
        }),
      ],
    },
    recent: [aTimelineActivity(), aStageChange()],
    ...fields,
  };
}

/** The dashboard, with a server that takes a follow-up off the list once it's done. */
function open(initial: DashboardData, saveResponse?: [number, unknown]) {
  let data = initial;
  const calls = fakeApi({
    "GET /api/dashboard": () => data,
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "GET /api/contacts": () => [],
    "GET /api/organizations": () => [],
    "PATCH /api/activities/300": (body) => {
      if (saveResponse) return saveResponse;
      data = { ...data, follow_ups: { ...data.follow_ups, overdue: [] } };
      return body;
    },
  });
  renderWithApp(<Dashboard />);
  return calls;
}

const region = (name: string) => screen.getByRole("region", { name });
const followUps = (name: string) => within(region("Follow-ups")).getByRole("group", { name });

beforeEach(() => {
  // jsdom gives everything a size of 0, and the charts draw nothing at that size.
  // Only the charts get one: their labels, which are measured too, would overlap and be left out.
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const isChart = this.matches(".recharts-responsive-container, .recharts-wrapper");
    return isChart ? new DOMRect(0, 0, CHART.width, CHART.height) : new DOMRect();
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("Dashboard figures", () => {
  it("greets with today's date and shows the figures", async () => {
    open(aDashboard());
    expect(await screen.findByText(/Here's where sales stand on Saturday, November 21\./)).toBeInTheDocument();
    const figures = region("Figures");
    for (const text of ["$100,000", "4 open deals", "$35,000", "$480,000", "24 deals", "$40,000 this month"]) {
      expect(figures).toHaveTextContent(text);
    }
    expect(screen.getByText("Dec 2025 to Nov 2026")).toBeInTheDocument();
  });

  it("shortens a figure from $100 million, with the full one on hover", async () => {
    const data = aDashboard();
    open({ ...data, figures: { ...data.figures, open_pipeline_cents: 12_345_600_000 } });
    expect(await screen.findByText("$123.5M")).toHaveAttribute("title", "$123,456,000");
    expect(screen.getByText("$35,000")).not.toHaveAttribute("title");
  });

  it("opens the new deal form", async () => {
    const user = userEvent.setup();
    open(aDashboard());
    await user.click(await screen.findByRole("button", { name: "New deal" }));
    expect(await screen.findByRole("dialog", { name: "New deal" })).toBeInTheDocument();
  });

  it("offers to try again when it can't load", async () => {
    const user = userEvent.setup();
    let working = false;
    fakeApi({ "GET /api/dashboard": () => (working ? aDashboard() : [500, { detail: "Broken." }]) });
    renderWithApp(<Dashboard />);
    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
    expect(await within(screen.getByRole("main")).findByText("This page couldn't load.")).toBeInTheDocument();

    working = true;
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("heading", { name: "Dashboard" })).toBeInTheDocument();
  });
});

describe("Dashboard charts", () => {
  /** Point at the middle of a chart, as someone reading it would. */
  function hover(chart: HTMLElement) {
    const surface = chart.querySelector(".recharts-wrapper")!;
    fireEvent.mouseMove(surface, { clientX: CHART.width / 2, clientY: CHART.height / 2 });
  }

  it("gives each month's revenue and deals on hover", async () => {
    open(aDashboard());
    const revenue = await screen.findByRole("img", { name: /Revenue won by month/ });
    hover(revenue);
    const tooltip = await within(revenue).findByRole("tooltip");
    expect(tooltip).toHaveTextContent(/\w+ 2026/);
    expect(tooltip).toHaveTextContent("$40,000");
    expect(tooltip).toHaveTextContent("2 deals won");

    const deals = screen.getByRole("img", { name: /Deals won by month/ });
    hover(deals);
    expect(await within(deals).findByRole("tooltip")).toHaveTextContent("2 deals won");
  });

  it("names every funnel stage, with its deals, value and share of New", async () => {
    open(aDashboard());
    const funnel = await screen.findByRole("img", { name: /Sales funnel/ });
    await within(funnel).findByText("Negotiation");
    for (const text of ["New", "28 deals", "Qualified", "25 deals", "Proposal", "Won", "24 deals"]) {
      expect(funnel).toHaveTextContent(text);
    }
    expect(funnel).toHaveTextContent(/\$480k\s+82%/);

    hover(funnel);
    const tooltip = await within(funnel).findByRole("tooltip");
    expect(tooltip).toHaveTextContent(/Reached \w+/);
    expect(tooltip).toHaveTextContent(/\d+ deals · \d+% of New/);
  });

  it("lists the open value and deals in each stage, and links to the board", async () => {
    open(aDashboard());
    await screen.findByRole("heading", { name: "Dashboard" });
    const panel = region("Open pipeline by stage");
    const legend = within(panel).getAllByRole("listitem");
    expect(legend).toHaveLength(4);
    for (const text of ["New", "$50,000", "1 deal"]) expect(legend[0]).toHaveTextContent(text);
    for (const text of ["Negotiation", "$10,000", "1 deal"]) expect(legend[3]).toHaveTextContent(text);
    expect(within(panel).getByRole("link", { name: "View board" })).toHaveAttribute("href", "/pipeline");
  });

  it("gives a stage's share of the open value on hover", async () => {
    open(aDashboard());
    await screen.findByRole("heading", { name: "Dashboard" });
    const bar = within(region("Open pipeline by stage")).getByRole("img", { name: /Open pipeline by stage/ });
    await waitFor(() => expect(bar.querySelector(".recharts-bar-rectangle")).toBeInTheDocument());
    fireEvent.mouseOver(bar.querySelector(".recharts-bar-rectangle")!);
    const tooltip = await within(bar).findByRole("tooltip");
    for (const text of ["New", "$50,000", "1 deal · 50% of open value"]) expect(tooltip).toHaveTextContent(text);
  });
});

describe("Your day", () => {
  it("shows follow-ups by when they're due, each linked to its contact or deal", async () => {
    open(aDashboard());
    await screen.findByRole("heading", { name: "Your day" });
    const overdue = followUps("Overdue");
    expect(overdue).toHaveTextContent("Ring about the contract");
    expect(overdue).toHaveTextContent("Nov 18");
    expect(within(overdue).getByRole("link", { name: "Maria Lopez" })).toHaveAttribute("href", "/contacts/1");

    const comingUp = followUps("Next 7 days");
    expect(comingUp).toHaveTextContent("Nov 24");
    expect(within(comingUp).getByRole("link", { name: "Store refit" })).toHaveAttribute("href", "/deals/5");
  });

  it("marks a follow-up as done, and it leaves the list", async () => {
    const user = userEvent.setup();
    const calls = open(aDashboard());
    await user.click(await screen.findByRole("checkbox", { name: "Mark as done: Ring about the contract" }));
    expect(screen.getByRole("checkbox", { name: /Ring about/ })).toBeChecked();
    await screen.findAllByText("Follow-up marked as done");
    expect(calls.filter((c) => c.method === "PATCH")).toEqual([
      { method: "PATCH", path: "/api/activities/300", body: { done: true } },
    ]);
    await waitFor(() => expect(screen.queryByText("Ring about the contract")).not.toBeInTheDocument());
    expect(screen.getByText("Send the new quote")).toBeInTheDocument();
  });

  it("unticks a follow-up that didn't save, and says why", async () => {
    const user = userEvent.setup();
    open(aDashboard(), [404, { detail: "Activity not found." }]);
    await user.click(await screen.findByRole("checkbox", { name: /Ring about/ }));
    await screen.findAllByText("Activity not found.");
    expect(screen.getByRole("checkbox", { name: /Ring about/ })).not.toBeChecked();
  });

  it("shows the first 5 of a group, with a button for the rest", async () => {
    const user = userEvent.setup();
    const overdue = Array.from({ length: 7 }, (_, i) => aFollowUp({ id: 400 + i, description: `Call ${i + 1}` }));
    open(aDashboard({ follow_ups: { overdue, coming_up: [] } }));
    await screen.findByRole("heading", { name: "Your day" });
    const items = () => within(followUps("Overdue")).getAllByRole("listitem");
    expect(items()).toHaveLength(5);
    await user.click(screen.getByRole("button", { name: "Show all 7" }));
    expect(items()).toHaveLength(7);
    await user.click(screen.getByRole("button", { name: "Show fewer" }));
    expect(items()).toHaveLength(5);
  });

  it("lists recent activity and stage changes, naming the record and organization", async () => {
    open(aDashboard());
    await screen.findByRole("heading", { name: "Your day" });
    const [call, move] = within(region("Recent activity")).getAllByRole("listitem");
    expect(call).toHaveTextContent("Call: Talked through the quote");
    expect(call).toHaveTextContent("Acme Corp");
    expect(call).toHaveTextContent("Nov 20, 2026, 2:30 PM");
    expect(within(call).getByRole("link", { name: "Maria Lopez" })).toHaveAttribute("href", "/contacts/1");
    expect(move).toHaveTextContent("Moved from New to Proposal");
    expect(within(move).getByRole("link", { name: "Store refit" })).toHaveAttribute("href", "/deals/5");
  });

  it("says so when there's nothing due and nothing has happened", async () => {
    open(aDashboard({ follow_ups: { overdue: [], coming_up: [] }, recent: [] }));
    expect(await screen.findByText("Nothing due in the next 7 days.")).toBeInTheDocument();
    expect(screen.getByText("Nothing has happened yet.")).toBeInTheDocument();
  });
});
