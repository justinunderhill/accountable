import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Organization } from "../../api/types";
import { anOrganization } from "../../test/data";
import { fakeApi, renderWithApp } from "../../test/render";
import { OrganizationForm } from "./OrganizationForm";

function setup(organization?: Organization, answer: (body: unknown) => unknown = () => anOrganization()) {
  const calls = fakeApi({
    "GET /api/organizations/industries": () => ["Logistics", "Retail"],
    "POST /api/organizations": answer,
    "PATCH /api/organizations/10": answer,
  });
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(<OrganizationForm open onOpenChange={onOpenChange} organization={organization} onSaved={onSaved} />);
  const sent = () => calls.filter((c) => c.method !== "GET");
  return { user: userEvent.setup(), sent, onOpenChange, onSaved };
}

describe("OrganizationForm", () => {
  it("adds an organization, with https:// added to the website and blanks left empty", async () => {
    const { user, sent, onOpenChange, onSaved } = setup();
    await user.type(screen.getByLabelText("Name"), "  Acme Corp ");
    await user.type(screen.getByLabelText(/^Website/), "acme.com");
    await user.click(screen.getByRole("button", { name: "Add organization" }));

    expect(await screen.findByText("Organization saved")).toBeInTheDocument();
    expect(sent()).toEqual([
      {
        method: "POST",
        path: "/api/organizations",
        body: { name: "Acme Corp", website: "https://acme.com", industry: null, notes: null },
      },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).toHaveBeenCalledWith(anOrganization());
  });

  it("starts from the organization's details when editing, and saves with Enter", async () => {
    const { user, sent } = setup(anOrganization({ website: "HTTP://acme.com", notes: "Pays on time" }));
    expect(screen.getByRole("dialog", { name: "Edit organization" })).toBeInTheDocument();
    expect(screen.getByLabelText(/^Industry/)).toHaveValue("Retail");
    expect(screen.getByLabelText(/^Notes/)).toHaveValue("Pays on time");

    await user.clear(screen.getByLabelText(/^Industry/));
    await user.type(screen.getByLabelText("Name"), " Ltd{Enter}");
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).toEqual({
      method: "PATCH",
      path: "/api/organizations/10",
      body: { name: "Acme Corp Ltd", website: "HTTP://acme.com", industry: null, notes: "Pays on time" },
    });
  });

  it("starts with the focus on the name", async () => {
    setup();
    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveFocus());
  });

  it("suggests the industries in use", async () => {
    setup();
    const suggestions = () => [...document.querySelectorAll("datalist option")].map((o) => o.getAttribute("value"));
    await waitFor(() => expect(suggestions()).toEqual(["Logistics", "Retail"]));
  });

  it("says what to fix beside each field, without sending anything or losing what was typed", async () => {
    const { user, sent } = setup();
    await user.type(screen.getByLabelText(/^Website/), "not a website");
    await user.click(screen.getByRole("button", { name: "Add organization" }));

    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Enter a name."));
    expect(screen.getByLabelText(/^Website/)).toHaveAccessibleDescription("Enter a website, such as acme.com.");
    expect(screen.getByLabelText(/^Website/)).toHaveValue("not a website");
    expect(sent()).toEqual([]);
  });

  it("shows the server's message beside its field", async () => {
    const { user, onOpenChange } = setup(undefined, () => [
      422,
      { detail: "Some fields need fixing.", errors: { notes: "Keep this shorter." } },
    ]);
    await user.type(screen.getByLabelText("Name"), "Acme Corp");
    await user.click(screen.getByRole("button", { name: "Add organization" }));
    await waitFor(() => expect(screen.getByLabelText(/^Notes/)).toHaveAccessibleDescription("Keep this shorter."));
    expect(onOpenChange).not.toHaveBeenCalled();
  });

  it("keeps the form open with a message when the save fails", async () => {
    const { user, onOpenChange } = setup(anOrganization(), () => [404, { detail: "Organization not found." }]);
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Organization not found.");
    expect(onOpenChange).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled();
  });

  it("closes without saving on Cancel", async () => {
    const { user, sent, onOpenChange } = setup();
    await user.type(screen.getByLabelText("Name"), "Acme Corp");
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(sent()).toEqual([]);
  });
});
