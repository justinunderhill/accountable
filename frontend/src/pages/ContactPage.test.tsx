import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { ContactDetail } from "../api/types";
import { aContact, aDeal, anOrganization, aStageChange, aTimelineActivity, TODAY } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { ContactPage } from "./ContactPage";

const MARIA: ContactDetail = {
  ...aContact(),
  organization: { id: 10, name: "Acme Corp" },
  deals: [aDeal(), aDeal({ id: 7, name: "Data migration", late: true, value_cents: 2_500_000 })],
  timeline: [aTimelineActivity(), aStageChange()],
};

function open(contact: ContactDetail) {
  const calls = fakeApi({
    "GET /api/contacts/1": () => contact,
    "GET /api/contacts": () => [contact],
    "GET /api/organizations": () => [anOrganization()],
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "GET /api/contacts/1/delete-impact": () => ({ name: "Maria Lopez", deals: [], activity_count: 1 }),
    "DELETE /api/contacts/1": () => [204, null],
    "POST /api/activities": (body) => [201, body],
  });
  renderWithApp(<ContactPage />, { path: "/contacts/:id", at: "/contacts/1" });
  return calls;
}

describe("ContactPage", () => {
  it("shows the person's details", async () => {
    open(MARIA);
    const heading = await screen.findByRole("heading", { name: "Maria Lopez" });
    expect(heading.parentElement).toHaveTextContent("Lead");
    expect(screen.getByText(/Buyer at/)).toHaveTextContent("Buyer at Acme Corp");
    expect(screen.getByRole("link", { name: "maria@acme.com" })).toHaveAttribute("href", "mailto:maria@acme.com");
    expect(screen.getByText("(555) 201-3344")).toBeInTheDocument();
    for (const link of screen.getAllByRole("link", { name: "Acme Corp" })) {
      expect(link).toHaveAttribute("href", "/organizations/10");
    }
  });

  it("lists their deals, marking the late one, and labels timeline entries with the deal", async () => {
    open(MARIA);
    const [refit, migration] = within(await screen.findByRole("list", { name: "Deals" })).getAllByRole("listitem");
    for (const text of ["Store refit", "Proposal", "$10,000"]) expect(refit).toHaveTextContent(text);
    expect(refit).not.toHaveTextContent("Late");
    for (const text of ["Data migration", "Late", "$25,000"]) expect(migration).toHaveTextContent(text);

    const timeline = screen.getByRole("list", { name: "Timeline" });
    expect(timeline).toHaveTextContent("Talked through the quote");
    expect(timeline).toHaveTextContent("Moved from New to Proposal");
    expect(within(timeline).getByRole("link", { name: "Store refit" })).toHaveAttribute("href", "/deals/5");
  });

  it("says what's missing when there's nothing else on record", async () => {
    open({
      ...MARIA,
      organization: null,
      organization_id: null,
      organization_name: null,
      email: null,
      phone: null,
      job_title: null,
      deals: [],
      timeline: [],
    });
    expect(await screen.findByText(/No job title at/)).toHaveTextContent("No job title at No organization");
    expect(screen.getAllByText("None")).toHaveLength(2);
    expect(screen.getByText("No deals yet.")).toBeInTheDocument();
    expect(screen.getByText("Nothing logged yet.")).toBeInTheDocument();
  });

  it("opens the edit form filled in", async () => {
    const user = userEvent.setup();
    open(MARIA);
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit contact" });
    expect(within(dialog).getByDisplayValue("Maria Lopez")).toBeInTheDocument();
  });

  it("starts a new deal with this contact and their organization filled in", async () => {
    const user = userEvent.setup();
    open(MARIA);
    await user.click(await screen.findByRole("button", { name: "New deal" }));
    const dialog = await screen.findByRole("dialog", { name: "New deal" });
    expect(await within(dialog).findByText("Maria Lopez")).toBeInTheDocument();
    expect(await within(dialog).findByText("Acme Corp")).toBeInTheDocument();
  });

  it("logs an activity on this contact", async () => {
    const user = userEvent.setup();
    const calls = open(MARIA);
    await user.click(await screen.findByRole("button", { name: "Log activity" }));
    const dialog = await screen.findByRole("dialog", { name: "Log activity" });
    await user.type(within(dialog).getByRole("textbox", { name: /Description/ }), "Sent the brochure");
    await user.click(within(dialog).getByRole("button", { name: "Log activity" }));
    await screen.findAllByText("Activity saved");
    expect(calls.find((c) => c.method === "POST")?.body).toMatchObject({
      contact_id: 1,
      description: "Sent the brochure",
    });
  });

  it("leaves the page once the contact is deleted", async () => {
    const user = userEvent.setup();
    const calls = open(MARIA);
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete contact" });
    await within(dialog).findByText("Maria Lopez will be deleted, along with 1 activity.");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Another page")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual(["/api/contacts/1"]);
  });

  it("says a contact who doesn't exist may have been deleted, and links back to the list", async () => {
    fakeApi({ "GET /api/contacts/1": () => [404, { detail: "Contact not found." }] });
    renderWithApp(<ContactPage />, { path: "/contacts/:id", at: "/contacts/1" });
    expect(await screen.findByText("This contact doesn't exist. It may have been deleted.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All contacts" })).toHaveAttribute("href", "/contacts");
  });
});
