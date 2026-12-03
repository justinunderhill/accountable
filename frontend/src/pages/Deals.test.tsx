import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Deal } from "../api/types";
import { aDeal, TODAY } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { Deals } from "./Deals";

const REFIT = aDeal();
const WON = aDeal({ id: 6, name: "Annual support", stage: "won", probability: 100, expected_cents: 1_000_000 });
const LATE = aDeal({
  id: 7,
  name: "Data migration",
  organization_id: null,
  organization_name: null,
  stage: "new",
  probability: 35,
  probability_by_hand: true,
  close_date: "2026-11-01",
  late: true,
});

function open(deals: Deal[], at = "/deals") {
  fakeApi({
    "GET /api/deals": () => deals,
    "GET /api/contacts": () => [],
    "GET /api/organizations": () => [],
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "GET /api/deals/7/delete-impact": () => ({ name: "Data migration", activity_count: 2, stage_change_count: 0 }),
  });
  renderWithApp(<Deals />, { path: "/deals", at });
}

const names = () =>
  within(screen.getByRole("table", { name: "Deals" }))
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("link")[0].textContent);

describe("Deals", () => {
  it("lists each deal with its figures and links", async () => {
    open([REFIT, LATE]);
    const refit = await screen.findByRole("row", { name: /Store refit/ });
    expect(within(refit).getByRole("link", { name: "Store refit" })).toHaveAttribute("href", "/deals/5");
    expect(within(refit).getByRole("link", { name: "Acme Corp" })).toHaveAttribute("href", "/organizations/10");
    expect(within(refit).getByRole("link", { name: "Maria Lopez" })).toHaveAttribute("href", "/contacts/1");
    for (const text of ["Proposal", "$10,000", "50%", "$5,000", "Dec 15, 2026"]) expect(refit).toHaveTextContent(text);
    expect(refit).not.toHaveTextContent("Late");
    expect(refit).not.toHaveTextContent("*");
  });

  it("marks a late deal, a probability set by hand and a missing organization", async () => {
    open([LATE]);
    const row = await screen.findByRole("row", { name: /Data migration/ });
    expect(row).toHaveTextContent("Late");
    expect(row).toHaveTextContent("35%*");
    expect(row).toHaveTextContent("No organization");
  });

  it("sorts stages in pipeline order", async () => {
    const user = userEvent.setup();
    open([WON, REFIT, LATE]);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Stage" }));
    expect(names()).toEqual(["Data migration", "Store refit", "Annual support"]);
  });

  it("shows one stage when the address asks for it, with a way back to every deal", async () => {
    const user = userEvent.setup();
    open([REFIT, WON, LATE], "/deals?stage=won");
    expect(await screen.findByText(/Showing won deals only/)).toBeInTheDocument();
    expect(names()).toEqual(["Annual support"]);

    await user.click(screen.getByRole("link", { name: "Show every deal" }));
    expect(names()).toHaveLength(3);
    expect(screen.queryByText(/deals only/)).not.toBeInTheDocument();
  });

  it("shows every deal when the address names a stage that doesn't exist", async () => {
    open([REFIT, WON], "/deals?stage=nonsense");
    await screen.findByRole("table");
    expect(names()).toHaveLength(2);
  });

  it("doesn't ask for a first deal when only the filtered stage is empty", async () => {
    open([REFIT], "/deals?stage=lost");
    expect(await screen.findByText("No lost deals at the moment.")).toBeInTheDocument();
    expect(screen.queryByText(/first deal/)).not.toBeInTheDocument();
  });

  it("invites a first deal when there are none", async () => {
    const user = userEvent.setup();
    open([]);
    expect(await screen.findByText("Nothing here yet. Add your first deal.")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "New deal" })[0]);
    expect(await screen.findByRole("dialog", { name: "New deal" })).toBeInTheDocument();
  });

  it("edits and deletes from the row", async () => {
    const user = userEvent.setup();
    open([REFIT, LATE]);
    await user.click(await screen.findByRole("button", { name: "Edit Data migration" }));
    const form = await screen.findByRole("dialog", { name: "Edit deal" });
    expect(within(form).getByDisplayValue("Data migration")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(await screen.findByRole("button", { name: "Delete Data migration" }));
    expect(await screen.findByText("Data migration and its 2 activities will be deleted.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
