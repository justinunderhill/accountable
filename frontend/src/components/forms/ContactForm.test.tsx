import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Contact } from "../../api/types";
import { aContact, anOrganization } from "../../test/data";
import { fakeApi, renderWithApp } from "../../test/render";
import { ContactForm } from "./ContactForm";

interface Setup {
  contact?: Contact;
  defaults?: { organization_id?: number };
  answer?: (body: unknown) => unknown;
}

function setup({ contact, defaults, answer = () => aContact() }: Setup = {}) {
  const calls = fakeApi({
    "GET /api/organizations": () => [anOrganization(), anOrganization({ id: 11, name: "Beta Freight" })],
    "POST /api/contacts": answer,
    "PATCH /api/contacts/1": answer,
  });
  const onOpenChange = vi.fn();
  const onSaved = vi.fn();
  renderWithApp(
    <ContactForm open onOpenChange={onOpenChange} contact={contact} defaults={defaults} onSaved={onSaved} />,
  );
  const sent = () => calls.filter((c) => c.method !== "GET");
  return { user: userEvent.setup(), sent, onOpenChange, onSaved };
}

const organization = () => screen.getByRole("combobox", { name: "Organization" });

describe("ContactForm", () => {
  it("adds a contact, as a lead unless another status is picked", async () => {
    const { user, sent, onOpenChange, onSaved } = setup();
    await user.type(screen.getByLabelText("Name"), "Maria Lopez");
    await user.click(organization());
    await user.type(screen.getByPlaceholderText("Search organizations"), "beta");
    await user.click(await screen.findByRole("option", { name: /Beta Freight/ }));
    await user.type(screen.getByLabelText(/^Email/), "maria@beta.com");
    await user.click(screen.getByRole("button", { name: "Add contact" }));

    expect(await screen.findByText("Contact saved")).toBeInTheDocument();
    expect(sent()).toEqual([
      {
        method: "POST",
        path: "/api/contacts",
        body: {
          name: "Maria Lopez",
          organization_id: 11,
          job_title: null,
          email: "maria@beta.com",
          phone: null,
          status: "lead",
        },
      },
    ]);
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onSaved).toHaveBeenCalledWith(aContact());
  });

  it("starts with the organization it was opened from", async () => {
    setup({ defaults: { organization_id: 10 } });
    await waitFor(() => expect(organization()).toHaveTextContent("Acme Corp"));
  });

  it("starts from the contact's details when editing", async () => {
    const { user, sent } = setup({ contact: aContact({ status: "qualified" }) });
    expect(screen.getByRole("dialog", { name: "Edit contact" })).toBeInTheDocument();
    expect(screen.getByLabelText("Status")).toHaveValue("qualified");

    await user.selectOptions(screen.getByLabelText("Status"), "Customer");
    await user.clear(screen.getByLabelText(/^Phone/));
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(sent()).toHaveLength(1));
    expect(sent()[0]).toEqual({
      method: "PATCH",
      path: "/api/contacts/1",
      body: {
        name: "Maria Lopez",
        organization_id: 10,
        job_title: "Buyer",
        email: "maria@acme.com",
        phone: null,
        status: "customer",
      },
    });
  });

  it("asks for an organization when editing a contact whose organization was deleted", async () => {
    const { user, sent } = setup({ contact: aContact({ organization_id: null, organization_name: null }) });
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(await screen.findByText("Pick an organization.")).toBeInTheDocument();
    expect(sent()).toEqual([]);
  });

  it("says what to fix beside each field, without sending anything", async () => {
    const { user, sent } = setup();
    await user.type(screen.getByLabelText(/^Email/), "maria at acme");
    await user.click(screen.getByRole("button", { name: "Add contact" }));

    await waitFor(() => expect(screen.getByLabelText("Name")).toHaveAccessibleDescription("Enter a name."));
    expect(organization()).toHaveAccessibleDescription("Pick an organization.");
    expect(screen.getByLabelText(/^Email/)).toHaveAccessibleDescription(
      "Enter a valid email address, such as name@company.com.",
    );
    expect(screen.getByLabelText(/^Email/)).toHaveValue("maria at acme");
    expect(sent()).toEqual([]);
  });

  it("shows the server's messages beside their fields", async () => {
    const { user, onOpenChange } = setup({
      contact: aContact(),
      answer: () => [
        422,
        {
          detail: "Some fields need fixing.",
          errors: { organization_id: "That organization doesn't exist.", phone: "Check this number." },
        },
      ],
    });
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(organization()).toHaveAccessibleDescription("That organization doesn't exist."));
    expect(screen.getByLabelText(/^Phone/)).toHaveAccessibleDescription("Check this number.");
    expect(onOpenChange).not.toHaveBeenCalled();
  });
});
