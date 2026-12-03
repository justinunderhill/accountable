import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Organization } from "../api/types";
import { anOrganization } from "../test/data";
import { fakeApi, renderWithApp } from "../test/render";
import { Organizations } from "./Organizations";

const ACME = anOrganization({ website: "https://acme.com/", contact_count: 4, open_deal_count: 3 });
const BARE = anOrganization({ id: 11, name: "Beta Freight", website: null, industry: null });

function open(organizations: Organization[]) {
  fakeApi({
    "GET /api/organizations": () => organizations,
    "GET /api/organizations/industries": () => ["Retail"],
    "GET /api/organizations/10/delete-impact": () => ({ name: "Acme Corp", contact_count: 4, deal_count: 3 }),
  });
  renderWithApp(<Organizations />);
}

describe("Organizations", () => {
  it("lists each organization with its website and counts", async () => {
    open([ACME, BARE]);
    const acme = await screen.findByRole("row", { name: /Acme Corp/ });
    expect(within(acme).getByRole("link", { name: "Acme Corp" })).toHaveAttribute("href", "/organizations/10");
    expect(within(acme).getByRole("link", { name: "acme.com" })).toHaveAttribute("href", "https://acme.com/");
    const cells = within(acme).getAllByRole("cell");
    expect(cells.slice(0, 5).map((c) => c.textContent)).toEqual(["Acme Corp", "Retail", "acme.com", "4", "3"]);
  });

  it("finds organizations with no industry or website by the text shown", async () => {
    const user = userEvent.setup();
    open([ACME, BARE]);
    await user.type(await screen.findByRole("searchbox"), "none");
    expect(screen.getByRole("row", { name: /Beta Freight/ })).toBeInTheDocument();
    expect(screen.queryByRole("row", { name: /Acme Corp/ })).not.toBeInTheDocument();
  });

  it("invites a first organization when there are none", async () => {
    const user = userEvent.setup();
    open([]);
    expect(await screen.findByText("Nothing here yet. Add your first organization.")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "New organization" })[0]);
    expect(await screen.findByRole("dialog", { name: "New organization" })).toBeInTheDocument();
  });

  it("edits and deletes from the row", async () => {
    const user = userEvent.setup();
    open([ACME, BARE]);
    await user.click(await screen.findByRole("button", { name: "Edit Beta Freight" }));
    const form = await screen.findByRole("dialog", { name: "Edit organization" });
    expect(within(form).getByDisplayValue("Beta Freight")).toBeInTheDocument();
    await user.keyboard("{Escape}");

    await user.click(await screen.findByRole("button", { name: "Delete Acme Corp" }));
    expect(await screen.findByText(/Its 4 contacts and 3 deals will be kept/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
