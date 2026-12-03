import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Deal, Pipeline as PipelineData, Stage } from "../api/types";
import { STAGE_KEYS } from "../lib/stages";
import { aContact, aDeal, anOrganization, TODAY } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { Pipeline } from "./Pipeline";
import { columnTotals } from "./pipeline/boardState";

const REFIT = aDeal({ id: 1, name: "Store refit", stage: "new", probability: 10, expected_cents: 100_000 });
const LIGHTING = aDeal({
  id: 2,
  name: "Lighting",
  stage: "new",
  value_cents: 200_000,
  probability: 10,
  expected_cents: 20_000,
  position: 1,
});
const SHELVING = aDeal({
  id: 3,
  name: "Shelving",
  stage: "qualified",
  value_cents: 400_000,
  probability: 25,
  expected_cents: 100_000,
  close_date: "2026-11-01",
  late: true,
});
const SIGNAGE = aDeal({ id: 4, name: "Signage", stage: "won", probability: 100, expected_cents: 1_000_000 });
const DEALS = [REFIT, LIGHTING, SHELVING, SIGNAGE];

function pipelineOf(deals: Deal[]): PipelineData {
  const columns = STAGE_KEYS.map((stage) => {
    const cards = deals.filter((d) => d.stage === stage);
    return { stage, ...columnTotals(cards), deals: cards };
  });
  return { columns, totals: { open_cents: 0, expected_cents: 0, open_count: 0 } };
}

const COLUMN_WIDTH = 200;
const CARD_HEIGHT = 100;

/** jsdom has no layout, so place the columns side by side and each column's cards one under another. */
function rectFor(element: Element): DOMRect {
  const column = element.closest<HTMLElement>("[data-stage]");
  const left = column ? STAGE_KEYS.indexOf(column.dataset.stage as Stage) * COLUMN_WIDTH : 0;
  if (element.matches(".col-list")) return new DOMRect(left, 0, COLUMN_WIDTH, CARD_HEIGHT * 10);
  if (element.matches("[data-deal-id]")) {
    const place = [...element.parentElement!.children].indexOf(element);
    return new DOMRect(left, place * CARD_HEIGHT, COLUMN_WIDTH, CARD_HEIGHT);
  }
  const { left: x, top: y } = element.parentElement?.style ?? { left: "", top: "" };
  // The copy that follows the pointer starts where dnd-kit puts it.
  return new DOMRect(parseFloat(x) || 0, parseFloat(y) || 0, COLUMN_WIDTH, CARD_HEIGHT);
}

beforeEach(() => {
  vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (this: Element) {
    return rectFor(this);
  });
  return () => vi.restoreAllMocks();
});

interface Fakes {
  deals?: () => Deal[];
  move?: (id: number) => unknown;
}

async function openBoard({ deals = () => DEALS, move = () => ({}) }: Fakes = {}) {
  const calls = fakeApi({
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "GET /api/pipeline": () => pipelineOf(deals()),
    "GET /api/contacts": () => [aContact()],
    "GET /api/organizations": () => [anOrganization()],
    ...Object.fromEntries(DEALS.map((d) => [`POST /api/deals/${d.id}/move`, () => move(d.id)])),
  });
  const user = userEvent.setup();
  renderWithApp(<Pipeline />);
  await screen.findByRole("heading", { level: 1, name: "Pipeline" });
  return { user, calls, moves: () => calls.filter((c) => c.path.endsWith("/move")) };
}

const column = (name: string) => screen.getByRole("region", { name: `${name} column` });
const card = (name: string) => screen.getByRole("button", { name: new RegExp(`^${name}, `) });
const cardNames = (name: string) =>
  within(column(name))
    .queryAllByRole("button", { name: /, \$/ })
    .map((c) => c.getAttribute("aria-label")!.split(",")[0]);

/** Pick a card up with Space and press the arrows, waiting for the board to follow each one. */
async function carry(user: ReturnType<typeof userEvent.setup>, name: string, ...arrows: [key: string, over: string][]) {
  card(name).focus();
  await user.keyboard(" ");
  await screen.findByText(new RegExp(`^(Picked up ${name}|${name} is over)`));
  for (const [key, over] of arrows) {
    await user.keyboard(`{${key}}`);
    await screen.findByText(`${name} is over ${over}.`);
  }
}

describe("Pipeline", () => {
  it("says it's loading, then shows each stage's cards and totals", async () => {
    const opened = openBoard();
    expect(screen.getByRole("status")).toHaveTextContent("Loading...");
    await opened;

    expect(cardNames("New")).toEqual(["Store refit", "Lighting"]);
    expect(cardNames("Qualified")).toEqual(["Shelving"]);
    expect(cardNames("Won")).toEqual(["Signage"]);
    expect(column("Lost")).toHaveTextContent("Drop a deal here");
    expect(within(column("New")).getByTestId("column-total")).toHaveTextContent("$12,000");
    expect(within(column("New")).getByTestId("column-expected")).toHaveTextContent("$1,200");
  });

  it("leaves Won out of the open totals", async () => {
    await openBoard();
    expect(screen.getByTestId("board-open")).toHaveTextContent("$16,000");
    expect(screen.getByTestId("board-expected")).toHaveTextContent("$2,200");
    expect(screen.getByTestId("board-count")).toHaveTextContent("3");
  });

  it("offers to try again when the board can't load", async () => {
    fakeApi({});
    renderWithApp(<Pipeline />);
    expect(await screen.findByText("This page couldn't load.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("adds a deal in the column it was started from", async () => {
    const { user } = await openBoard();
    await user.click(screen.getByRole("button", { name: "Add a deal in Negotiation" }));
    const form = await screen.findByRole("dialog", { name: "New deal" });
    expect(within(form).getByLabelText("Stage")).toHaveValue("negotiation");

    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "New deal" }));
    expect(within(await screen.findByRole("dialog")).getByLabelText("Stage")).toHaveValue("new");
  });

  it("opens a deal when its card is clicked", async () => {
    const { user } = await openBoard();
    await user.click(card("Shelving"));
    expect(await screen.findByText("Another page")).toBeInTheDocument();
  });

  it("opens a deal with Enter", async () => {
    const { user } = await openBoard();
    card("Shelving").focus();
    await user.keyboard("{Enter}");
    expect(await screen.findByText("Another page")).toBeInTheDocument();
  });
});

describe("moving a card with the keyboard", () => {
  it("changes its stage and the totals before the server answers", async () => {
    const { user, moves } = await openBoard();
    const answer = globalThis.fetch;
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
      if (url.endsWith("/move")) await held;
      return answer(url, init);
    });

    await carry(user, "Store refit", ["ArrowRight", "position 1 in Qualified"]);
    await user.keyboard(" ");

    expect(await screen.findByText("Store refit moved to Qualified.")).toBeInTheDocument();
    expect(cardNames("New")).toEqual(["Lighting"]);
    expect(cardNames("Qualified")).toContain("Store refit");
    expect(card("Store refit")).toHaveTextContent("25%");
    expect(within(column("Qualified")).getByTestId("column-total")).toHaveTextContent("$14,000");
    expect(screen.getByTestId("board-expected")).toHaveTextContent("$3,700");
    expect(moves()).toEqual([]);

    release();
    await waitFor(() => expect(moves()).toHaveLength(1));
    expect(moves()[0]).toMatchObject({ path: "/api/deals/1/move", body: { stage: "qualified" } });
  });

  it("reorders a card within its column", async () => {
    const { user, moves } = await openBoard();
    await carry(user, "Store refit", ["ArrowDown", "position 2 in New"]);
    await user.keyboard(" ");
    await waitFor(() => expect(moves()).toHaveLength(1));
    expect(moves()[0]).toMatchObject({ path: "/api/deals/1/move", body: { stage: "new", index: 1 } });
  });

  it("puts the card back when the move doesn't save, and says why", async () => {
    const { user } = await openBoard({ move: () => [409, { detail: "That deal has gone." }] });
    await carry(user, "Store refit", ["ArrowRight", "position 1 in Qualified"]);
    await user.keyboard(" ");

    // Radix also announces a toast's text for screen readers, so it can appear twice.
    expect((await screen.findAllByText(/That move didn't save: That deal has gone\./)).length).toBeGreaterThan(0);
    await waitFor(() => expect(cardNames("New")).toEqual(["Store refit", "Lighting"]));
    expect(cardNames("Qualified")).toEqual(["Shelving"]);
    expect(screen.getByTestId("board-expected")).toHaveTextContent("$2,200");
  });

  it("puts the card back on Escape, without telling the server", async () => {
    const { user, moves } = await openBoard();
    await carry(user, "Store refit", ["ArrowRight", "position 1 in Qualified"]);
    await user.keyboard("{Escape}");

    expect(await screen.findByText("Moving Store refit was cancelled.")).toBeInTheDocument();
    expect(cardNames("New")).toEqual(["Store refit", "Lighting"]);
    expect(moves()).toEqual([]);
  });

  it("doesn't tell the server about a card put down where it was", async () => {
    const { user, moves } = await openBoard();
    await carry(user, "Store refit");
    await user.keyboard(" ");
    expect(await screen.findByText("Dropped Store refit.")).toBeInTheDocument();
    expect(moves()).toEqual([]);
  });

  it("shows the server's state after a move", async () => {
    let deals = DEALS;
    const { user } = await openBoard({
      deals: () => deals,
      move: () => {
        deals = [...DEALS, aDeal({ id: 9, name: "Added elsewhere", stage: "lost" })];
        return {};
      },
    });
    await carry(user, "Store refit", ["ArrowRight", "position 1 in Qualified"]);
    await user.keyboard(" ");
    await waitFor(() => expect(cardNames("Lost")).toEqual(["Added elsewhere"]));
  });

  it("takes state that arrives during a drag once the drag is over", async () => {
    let deals = DEALS;
    const { user, calls } = await openBoard({ deals: () => deals });
    const reads = () => calls.filter((c) => c.path === "/api/pipeline").length;
    await carry(user, "Store refit", ["ArrowRight", "position 1 in Qualified"]);

    deals = [...DEALS, aDeal({ id: 9, name: "Added elsewhere", stage: "lost" })];
    const before = reads();
    // Coming back online refetches.
    window.dispatchEvent(new Event("offline"));
    window.dispatchEvent(new Event("online"));
    await waitFor(() => expect(reads()).toBe(before + 1));
    expect(cardNames("Lost")).toEqual([]);

    await user.keyboard("{Escape}");
    await waitFor(() => expect(cardNames("Lost")).toEqual(["Added elsewhere"]));
    expect(cardNames("New")).toEqual(["Store refit", "Lighting"]);
  });
});
