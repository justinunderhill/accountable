import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { TimelineEntry } from "../api/types";
import { TODAY, aStageChange, aTimelineActivity } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { Timeline } from "./Timeline";

interface Setup {
  showDeal?: boolean;
  answer?: () => unknown;
}

function setup(entries: TimelineEntry[], { showDeal, answer = () => ({}) }: Setup = {}) {
  const calls = fakeApi({
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "PATCH /api/activities/100": answer,
    "DELETE /api/activities/100": () => [204, null],
  });
  renderWithApp(<Timeline entries={entries} showDeal={showDeal} emptyLine="Nothing logged yet." />);
  return { user: userEvent.setup(), sent: () => calls.filter((c) => c.method !== "GET") };
}

describe("Timeline", () => {
  it("says when there's nothing in it", () => {
    setup([]);
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("shows activities and stage changes in the order given, and only activities can be changed", () => {
    setup([aTimelineActivity(), aStageChange({ from_stage: "proposal", to_stage: "negotiation" })]);
    const [call, move] = within(screen.getByRole("list", { name: "Timeline" })).getAllByRole("listitem");
    expect(call).toHaveTextContent("Call: Talked through the quote");
    expect(call).toHaveTextContent("Nov 20, 2026, 2:30 PM");
    expect(within(call).getByRole("button", { name: "Edit call" })).toBeInTheDocument();
    expect(move).toHaveTextContent("Moved from Proposal to Negotiation");
    expect(within(move).queryByRole("button")).not.toBeInTheDocument();
  });

  it("links entries from a deal to it, where that's asked for", () => {
    setup([aStageChange(), aTimelineActivity()], { showDeal: true });
    const links = screen.getAllByRole("link");
    expect(links).toHaveLength(1);
    expect(links[0]).toHaveTextContent("Store refit");
    expect(links[0]).toHaveAttribute("href", "/deals/5");
  });

  it("leaves the deal's name out on the deal's own page", () => {
    setup([aStageChange()]);
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it.each([
    ["2026-11-20", false, "Overdue: Nov 20"],
    ["2026-11-21", false, "Follow up Nov 21"],
    ["2026-12-20", false, "Follow up Dec 20"],
    ["2026-11-18", true, "Done"],
  ])("labels a follow-up for %s, done: %s, as %s", async (follow_up_date, done, label) => {
    setup([aTimelineActivity({ follow_up_date, done })]);
    expect(await screen.findByRole("button", { name: label, pressed: done })).toBeInTheDocument();
  });

  it("marks a follow-up done with a click", async () => {
    const { user, sent } = setup([aTimelineActivity({ follow_up_date: "2026-11-24" })]);
    await user.click(screen.getByRole("button", { name: "Follow up Nov 24" }));
    expect(await screen.findByText("Follow-up marked as done")).toBeInTheDocument();
    expect(sent()).toEqual([{ method: "PATCH", path: "/api/activities/100", body: { done: true } }]);
  });

  it("marks a done follow-up as not done with a click", async () => {
    const { user, sent } = setup([aTimelineActivity({ follow_up_date: "2026-11-24", done: true })]);
    await user.click(await screen.findByRole("button", { name: "Done" }));
    expect(await screen.findByText("Follow-up marked as not done")).toBeInTheDocument();
    expect(sent()[0].body).toEqual({ done: false });
  });

  it("says when marking a follow-up didn't save", async () => {
    const { user } = setup([aTimelineActivity({ follow_up_date: "2026-11-24" })], {
      answer: () => [404, { detail: "Activity not found." }],
    });
    await user.click(screen.getByRole("button", { name: "Follow up Nov 24" }));
    expect(await screen.findByText("Activity not found.")).toBeInTheDocument();
  });

  it("edits an entry in the activity form", async () => {
    const { user } = setup([aTimelineActivity()]);
    await user.click(screen.getByRole("button", { name: "Edit call" }));
    expect(screen.getByRole("dialog", { name: "Edit activity" })).toBeInTheDocument();
    expect(screen.getByLabelText("Description")).toHaveValue("Talked through the quote");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("asks before deleting an entry", async () => {
    const { user, sent } = setup([aTimelineActivity()]);
    await user.click(screen.getByRole("button", { name: "Delete call" }));
    expect(screen.getByText("This activity will be deleted.")).toBeInTheDocument();
    expect(sent()).toEqual([]);
    await user.click(screen.getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Activity deleted")).toBeInTheDocument();
    expect(sent()).toEqual([{ method: "DELETE", path: "/api/activities/100", body: undefined }]);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });
});
