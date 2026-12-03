import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { OrganizationDetail } from "../api/types";
import { aContact, aDeal, anOrganization, TODAY } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { OrganizationPage } from "./OrganizationPage";

const ACME: OrganizationDetail = {
  ...anOrganization({ notes: "Prefers calls in the morning" }),
  contacts: [
    aContact({ id: 2, name: "Tom Okafor", status: "customer" }),
    aContact(),
    aContact({ id: 3, name: "Ana Silva", status: "qualified" }),
  ],
  deals: [aDeal(), aDeal({ id: 6, name: "Annual support", stage: "won" })],
  open_pipeline_cents: 1_000_000,
  won_cents: 4_200_000,
};

function open(organization: OrganizationDetail) {
  const calls = fakeApi({
    "GET /api/organizations/10": () => organization,
    "GET /api/organizations": () => [organization],
    "GET /api/organizations/industries": () => [],
    "GET /api/contacts": () => organization.contacts,
    "GET /api/health": () => ({ status: "ok", today: TODAY }),
    "GET /api/organizations/10/delete-impact": () => ({ name: "Acme Corp", contact_count: 0, deal_count: 0 }),
    "DELETE /api/organizations/10": () => [204, null],
  });
  renderWithApp(<OrganizationPage />, { path: "/organizations/:id", at: "/organizations/10" });
  return calls;
}

describe("OrganizationPage", () => {
  it("shows the organization, its figures, and its contacts and deals", async () => {
    open(ACME);
    expect(await screen.findByRole("heading", { name: "Acme Corp" })).toBeInTheDocument();
    expect(screen.getByText("Retail")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "acme.com" })).toHaveAttribute("href", "https://acme.com");
    expect(screen.getByText("Prefers calls in the morning")).toBeInTheDocument();
    const openPipeline = screen.getByText("Open pipeline").parentElement;
    expect(openPipeline).toHaveTextContent("$10,000");
    expect(openPipeline).toHaveTextContent("1 open deal");
    const won = screen.getByText("Revenue won, all time").parentElement;
    expect(won).toHaveTextContent("$42,000");
    expect(won).toHaveTextContent("1 deal won");

    const contacts = screen.getByRole("table", { name: "Contacts at Acme Corp" });
    expect(within(contacts).getByRole("link", { name: "Maria Lopez" })).toHaveAttribute("href", "/contacts/1");
    const deals = screen.getByRole("table", { name: "Deals with Acme Corp" });
    expect(within(deals).getByRole("link", { name: "Annual support" })).toHaveAttribute("href", "/deals/6");
  });

  it("sorts its contacts by status in the same order as the contacts table", async () => {
    const user = userEvent.setup();
    open(ACME);
    const table = await screen.findByRole("table", { name: "Contacts at Acme Corp" });
    await user.click(within(table).getByRole("button", { name: "Status" }));
    const rows = within(table).getAllByRole("row").slice(1);
    expect(rows.map((row) => within(row).getAllByRole("cell").at(-1)?.textContent)).toEqual([
      "Lead",
      "Qualified",
      "Customer",
    ]);
  });

  it("says what's missing when there's nothing else on record", async () => {
    open({ ...ACME, industry: null, website: null, notes: null, contacts: [], deals: [] });
    expect(await screen.findByText("No industry set")).toBeInTheDocument();
    expect(screen.getAllByText("None")).toHaveLength(2);
    expect(screen.getByText("No contacts here yet.")).toBeInTheDocument();
    expect(screen.getByText("No deals here yet.")).toBeInTheDocument();
  });

  it("opens the edit form filled in", async () => {
    const user = userEvent.setup();
    open(ACME);
    await user.click(await screen.findByRole("button", { name: "Edit" }));
    const dialog = await screen.findByRole("dialog", { name: "Edit organization" });
    expect(within(dialog).getByDisplayValue("Acme Corp")).toBeInTheDocument();
  });

  it.each(["New contact", "New deal"])("opens %s with this organization filled in", async (action) => {
    const user = userEvent.setup();
    open(ACME);
    await user.click(await screen.findByRole("button", { name: action }));
    const dialog = await screen.findByRole("dialog", { name: action });
    expect(await within(dialog).findByText("Acme Corp")).toBeInTheDocument();
  });

  it("leaves the page once the organization is deleted", async () => {
    const user = userEvent.setup();
    const calls = open(ACME);
    await user.click(await screen.findByRole("button", { name: "Delete" }));
    const dialog = await screen.findByRole("dialog", { name: "Delete organization" });
    await within(dialog).findByText(/Acme Corp will be deleted/);
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(await screen.findByText("Another page")).toBeInTheDocument();
    expect(calls.filter((c) => c.method === "DELETE").map((c) => c.path)).toEqual(["/api/organizations/10"]);
  });

  it("says an organization that doesn't exist may have been deleted, and links back to the list", async () => {
    fakeApi({ "GET /api/organizations/10": () => [404, { detail: "Organization not found." }] });
    renderWithApp(<OrganizationPage />, { path: "/organizations/:id", at: "/organizations/10" });
    expect(await screen.findByText("This organization doesn't exist. It may have been deleted.")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All organizations" })).toHaveAttribute("href", "/organizations");
  });
});
