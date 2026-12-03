import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Activity, TimelineEntry } from "../../api/types";
import { aTimelineActivity } from "../../test/data";
import { fakeApi, renderWithApp } from "../../test/render";
import { ActivityForm } from "./ActivityForm";

const SAVED: Activity = {
  id: 100,
  type: "call",
  description: "Talked through the quote",
  occurred_at: "2026-11-20T14:30:00",
  follow_up_date: null,
  done: false,
  contact_id: 1,
  deal_id: null,
  created_at: "2026-11-20T14:31:00",
  updated_at: "2026-11-20T14:31:00",
};

interface Setup {
  activity?: Activity | TimelineEntry;
  target?: { contact_id: number } | { deal_id: number };
  answer?: (body: unknown) => unknown;
}

function setup({ activity, target, answer = () => SAVED }: Setup) {
  const calls = fakeApi({ "POST /api/activities": answer, "PATCH /api/activities/100": answer });
  const onOpenChange = vi.fn();
  renderWithApp(<ActivityForm open onOpenChange={onOpenChange} activity={activity} target={target} />);
  return { user: userEvent.setup(), calls, onOpenChange };
}

const description = () => screen.getByLabelText("Description");
const when = () => screen.getByLabelText<HTMLInputElement>("When it happened");
const followUp = () => screen.getByLabelText(/^Follow-up date/);

describe("ActivityForm", () => {
  it("logs an activity on the record it was opened from", async () => {
    const { user, calls, onOpenChange } = setup({ target: { deal_id: 5 } });
    await user.click(screen.getByRole("radio", { name: "Email" }));
    await user.type(description(), "Sent the quote");
    await user.clear(when());
    await user.type(when(), "2026-11-20T09:15");
    await user.type(followUp(), "2026-11-27");
    await user.click(screen.getByRole("button", { name: "Log activity" }));

    expect(await screen.findByText("Activity saved")).toBeInTheDocument();
    expect(calls).toEqual([
      {
        method: "POST",
        path: "/api/activities",
        body: {
          type: "email",
          description: "Sent the quote",
          occurred_at: "2026-11-20T09:15",
          follow_up_date: "2026-11-27",
          done: false,
          deal_id: 5,
        },
      },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("starts a new activity as a note that happened now, with nothing to mark done", async () => {
    const { user } = setup({ target: { contact_id: 1 } });
    expect(screen.getByRole("radio", { name: "Note" })).toBeChecked();
    const minutesAgo = (Date.now() - new Date(when().value).getTime()) / 60_000;
    expect(minutesAgo).toBeGreaterThanOrEqual(0);
    expect(minutesAgo).toBeLessThan(2);

    await user.type(followUp(), "2026-11-27");
    expect(screen.queryByRole("checkbox", { name: "Done" })).not.toBeInTheDocument();
  });

  it("edits a timeline entry without moving it to another record", async () => {
    const { user, calls } = setup({ activity: aTimelineActivity({ follow_up_date: "2026-11-24" }) });
    expect(screen.getByRole("dialog", { name: "Edit activity" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Call" })).toBeChecked();
    expect(when()).toHaveValue("2026-11-20T14:30");

    await user.click(screen.getByRole("checkbox", { name: "Done" }));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0]).toEqual({
      method: "PATCH",
      path: "/api/activities/100",
      body: {
        type: "call",
        description: "Talked through the quote",
        occurred_at: "2026-11-20T14:30",
        follow_up_date: "2026-11-24",
        done: true,
      },
    });
  });

  it("is no longer done once its follow-up date is removed", async () => {
    const { user, calls } = setup({ activity: { ...SAVED, follow_up_date: "2026-11-24", done: true } });
    expect(when()).toHaveValue("2026-11-20T14:30");
    expect(screen.getByRole("checkbox", { name: "Done" })).toBeChecked();

    await user.clear(followUp());
    expect(screen.queryByRole("checkbox", { name: "Done" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(calls).toHaveLength(1));
    expect(calls[0].body).toMatchObject({ follow_up_date: null, done: false });
  });

  it("says what to fix beside each field, without sending anything", async () => {
    const { user, calls } = setup({ target: { contact_id: 1 } });
    await user.type(description(), "   ");
    await user.clear(when());
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    await waitFor(() => expect(description()).toHaveAccessibleDescription("Enter a description."));
    expect(when()).toHaveAccessibleDescription("Enter the date and time it happened.");
    expect(calls).toEqual([]);
  });

  it("shows the server's message beside its field, or for the whole form when it has no field here", async () => {
    const errors = {
      description: "Keep this to 5000 characters or fewer.",
      contact_id: "That contact doesn't exist.",
    };
    const { user, onOpenChange } = setup({
      target: { contact_id: 1 },
      answer: () => [422, { detail: "Some fields need fixing.", errors }],
    });
    await user.type(description(), "Sent the quote");
    await user.click(screen.getByRole("button", { name: "Log activity" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("That contact doesn't exist.");
    expect(description()).toHaveAccessibleDescription("Keep this to 5000 characters or fewer.");
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
