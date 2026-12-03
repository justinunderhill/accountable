import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Contact } from "../api/types";
import { aContact, TODAY } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { Contacts } from "./Contacts";

const MARIA = aContact();
const TOM = aContact({
  id: 2,
  name: "Tom Okafor",
  organization_id: null,
  organization_name: null,
  email: null,
  phone: null,
  job_title: null,
  status: "customer",
});
const ANA = aContact({ id: 3, name: "Ana Silva", email: "ana@acme.com", status: "qualified" });

function open(initial: Contact[]) {
  let contacts = initial;
  const calls = fakeApi({
    "GET /api/contacts": () => contacts,
    "GET /api/organizations": () => [],
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "GET /api/contacts/2/delete-impact": () => ({ name: "Tom Okafor", deals: [], activity_count: 0 }),
    "DELETE /api/contacts/2": () => {
      contacts = contacts.filter((c) => c.id !== 2);
      return [204, null];
    },
  });
  renderWithApp(<Contacts />);
  return calls;
}

const names = () =>
  within(screen.getByRole("table", { name: "Contacts" }))
    .getAllByRole("row")
    .slice(1)
    .map((row) => within(row).getAllByRole("link")[0].textContent);

describe("Contacts", () => {
  it("lists each contact with links to the person, organization and email", async () => {
    open([MARIA, TOM]);
    const maria = await screen.findByRole("row", { name: /Maria Lopez/ });
    expect(within(maria).getByRole("link", { name: "Maria Lopez" })).toHaveAttribute("href", "/contacts/1");
    expect(within(maria).getByRole("link", { name: "Acme Corp" })).toHaveAttribute("href", "/organizations/10");
    expect(within(maria).getByRole("link", { name: "maria@acme.com" })).toHaveAttribute(
      "href",
      "mailto:maria@acme.com",
    );
    expect(maria).toHaveTextContent("Buyer");
    expect(maria).toHaveTextContent("Lead");

    const tom = screen.getByRole("row", { name: /Tom Okafor/ });
    expect(tom).toHaveTextContent("No organization");
    expect(tom).toHaveTextContent("Customer");
  });

  it("filters by status tab, with a count on each, and combines with search", async () => {
    const user = userEvent.setup();
    open([MARIA, TOM, ANA, aContact({ id: 4, name: "Lee Chen" })]);
    await screen.findByRole("table");
    expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual([
      "All4",
      "Leads2",
      "Qualified1",
      "Customers1",
    ]);

    await user.click(screen.getByRole("tab", { name: /Leads/ }));
    expect(names()).toEqual(["Maria Lopez", "Lee Chen"]);
    await user.type(screen.getByRole("searchbox"), "lee");
    expect(names()).toEqual(["Lee Chen"]);
  });

  it("sorts statuses in their own order", async () => {
    const user = userEvent.setup();
    open([TOM, ANA, MARIA]);
    await screen.findByRole("table");
    await user.click(screen.getByRole("button", { name: "Status" }));
    expect(names()).toEqual(["Maria Lopez", "Ana Silva", "Tom Okafor"]);
  });

  it("says so when no contact has the chosen status", async () => {
    const user = userEvent.setup();
    open([MARIA]);
    await user.click(await screen.findByRole("tab", { name: /Customers/ }));
    expect(screen.getByText("No contacts with this status yet.")).toBeInTheDocument();
  });

  it("invites a first contact when there are none", async () => {
    const user = userEvent.setup();
    open([]);
    expect(await screen.findByText("Nothing here yet. Add your first contact.")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "New contact" })[0]);
    expect(await screen.findByRole("dialog", { name: "New contact" })).toBeInTheDocument();
  });

  it("opens the edit form filled in with that row's contact", async () => {
    const user = userEvent.setup();
    open([MARIA, TOM]);
    await user.click(await screen.findByRole("button", { name: "Edit Tom Okafor" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit contact" });
    expect(within(dialog).getByDisplayValue("Tom Okafor")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("deletes a contact after confirming, and the row goes", async () => {
    const user = userEvent.setup();
    const calls = open([MARIA, TOM]);
    await user.click(await screen.findByRole("button", { name: "Delete Tom Okafor" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete contact" });
    await within(dialog).findByText("Tom Okafor will be deleted.");
    expect(calls.some((c) => c.method === "DELETE")).toBe(false);

    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => expect(screen.queryByText("Tom Okafor")).not.toBeInTheDocument());
    expect(calls).toContainEqual({ method: "DELETE", path: "/api/contacts/2", body: undefined });
    expect(names()).toEqual(["Maria Lopez"]);
  });
});
