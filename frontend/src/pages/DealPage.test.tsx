import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { DealDetail } from "../api/types";
import { aDeal, aStageChange, aTimelineActivity, TODAY } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { DealPage } from "./DealPage";

const REFIT: DealDetail = { ...aDeal(), timeline: [aTimelineActivity(), aStageChange()] };

/** The deal page, with a server that applies each move to the deal unless told to answer otherwise. */
function open(initial: DealDetail, moveResponse?: [number, unknown]) {
  let deal = initial;
  const calls = fakeApi({
    "GET /api/deals/5": () => deal,
    "GET /api/contacts": () => [],
    "GET /api/organizations": () => [],
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "GET /api/deals/5/delete-impact": () => ({ name: "Store refit", activity_count: 1, stage_change_count: 1 }),
    "DELETE /api/deals/5": () => [204, null],
    "POST /api/deals/5/move": (body) => {
      if (moveResponse) return moveResponse;
      const { stage } = body as Pick<DealDetail, "stage">;
      deal = { ...deal, stage, close_date: stage === "won" || stage === "lost" ? TODAY : deal.close_date };
      return deal;
    },
  });
  renderWithApp(<DealPage />, { path: "/deals/:id", at: "/deals/5" });
  return calls;
}

const stageButton = (name: string) =>
  within(screen.getByRole("group", { name: "Stage" })).getByRole("button", { name });
const moves = (calls: ReturnType<typeof open>) => calls.filter((c) => c.path.endsWith("/move")).map((c) => c.body);

describe("DealPage", () => {
  it("shows the deal's figures, links and timeline", async () => {
    open(REFIT);
    expect(await screen.findByRole("heading", { name: "Store refit" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Acme Corp" })).toHaveAttribute("href", "/organizations/10");
    expect(screen.getByRole("link", { name: "Maria Lopez" })).toHaveAttribute("href", "/contacts/1");
    expect(screen.getByText("Value").parentElement).toHaveTextContent("$10,000");
    expect(screen.getByText("Probability").parentElement).toHaveTextContent(/50%$/);
    expect(screen.getByText("Expected revenue").parentElement).toHaveTextContent("$5,000");
    expect(screen.getByText("Close date").parentElement).toHaveTextContent("Dec 15, 2026");
    expect(stageButton("Proposal")).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByText("Late")).not.toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Timeline" })).toHaveTextContent("Moved from New to Proposal");
  });

  it("marks a late deal, a probability set by hand and a missing organization", async () => {
    open({
      ...REFIT,
      organization_id: null,
      organization_name: null,
      late: true,
      probability: 35,
      probability_by_hand: true,
      timeline: [],
    });
    expect(await screen.findByText("Late")).toBeInTheDocument();
    expect(screen.getByText("Probability").parentElement).toHaveTextContent("35%*");
    expect(screen.getByText("No organization")).toBeInTheDocument();
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("moves the deal to the top of the stage that's clicked, and says so", async () => {
    const user = userEvent.setup();
    const calls = open(REFIT);
    await screen.findByRole("heading", { name: "Store refit" });
    await user.click(stageButton("Negotiation"));
    await screen.findAllByText("Store refit moved to Negotiation.");
    expect(moves(calls)).toEqual([{ stage: "negotiation", index: 0 }]);
    expect(stageButton("Negotiation")).toHaveAttribute("aria-pressed", "true");
  });

  it.each([
    ["Won", "won"],
    ["Lost", "lost"],
  ])("marks the deal as %s with the close date the server set", async (name, stage) => {
    const user = userEvent.setup();
    const calls = open(REFIT);
    await screen.findByRole("heading", { name: "Store refit" });
    await user.click(stageButton(name));
    await screen.findAllByText(`Store refit marked as ${stage}. Close date set to Nov 21, 2026.`);
    expect(moves(calls)).toEqual([{ stage, index: 0 }]);
    expect((await screen.findByText("Closed")).parentElement).toHaveTextContent("Nov 21, 2026");
  });

  it("sends nothing when the current stage is clicked", async () => {
    const user = userEvent.setup();
    const calls = open(REFIT);
    await screen.findByRole("heading", { name: "Store refit" });
    await user.click(stageButton("Proposal"));
    expect(moves(calls)).toEqual([]);
  });

  it("shows the server's message and keeps the stage when the move fails", async () => {
    const user = userEvent.setup();
    open(REFIT, [404, { detail: "Deal not found." }]);
    await screen.findByRole("heading", { name: "Store refit" });
    await user.click(stageButton("Won"));
    await screen.findAllByText("Deal not found.");
    expect(stageButton("Proposal")).toHaveAttribute("aria-pressed", "true");
  });

  it.each([
    ["Edit", "Edit deal"],
    ["Log activity", "Log activity"],
  ])("opens the form from the %s button", async (button, title) => {
    const user = userEvent.setup();
    open(REFIT);
    await user.click(await screen.findByRole("button", { name: button }));
    expect(await screen.findByRole("dialog", { name: title })).toBeInTheDocument();
  });

  it("leaves the page once the deal is deleted", async () => {
    const user = userEvent.setup();
    const calls = open(REFIT);
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete deal" });
    await within(dialog).findByText("Store refit, its 1 activity and its stage history will be deleted.");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Another page")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual(["/api/deals/5"]);
  });

  it("says a deal that doesn't exist may have been deleted, and links back to the list", async () => {
    fakeApi({ "GET /api/deals/5": () => [404, { detail: "Deal not found." }] });
    renderWithApp(<DealPage />, { path: "/deals/:id", at: "/deals/5" });
    expect(await screen.findByText("This deal doesn't exist. It may have been deleted.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All deals" })).toHaveAttribute("href", "/deals");
  });
});
