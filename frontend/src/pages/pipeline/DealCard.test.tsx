import { DndContext } from "@dnd-kit/core";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Deal } from "../../api/types";
import { aDeal } from "../../test/data";
import { renderWithApp } from "../../test/render";
import { DealCard } from "./DealCard";

function renderCard(fields: Partial<Deal> = {}) {
  const deal = aDeal(fields);
  const onOpen = vi.fn();
  renderWithApp(
    // No sensors: the board sets its own, and the default ones treat any press as a drag.
    <DndContext sensors={[]}>
      <DealCard deal={deal} onOpen={onOpen} />
    </DndContext>,
  );
  return { deal, onOpen, card: screen.getByRole("button", { name: /^Store refit/ }) };
}

describe("DealCard", () => {
  it("shows the deal's organization, value, probability, contact and close date", () => {
    const { card } = renderCard();
    for (const text of ["Store refit", "Acme Corp", "$10,000", "50%", "Maria Lopez", "Dec 15"]) {
      expect(card).toHaveTextContent(text);
    }
    expect(card).not.toHaveTextContent("Late");
  });

  it("says when a deal is late, to screen readers too", () => {
    const { card } = renderCard({ late: true });
    expect(card).toHaveTextContent("Late");
    expect(card).toHaveAccessibleName("Store refit, $10,000, late");
  });

  it("marks a probability set by hand, and a deal with no organization", () => {
    const { card } = renderCard({ probability: 65, probability_by_hand: true, organization_name: null });
    expect(card).toHaveTextContent("65%*");
    expect(screen.getByTitle("Probability set by hand")).toBeInTheDocument();
    expect(card).toHaveTextContent("No organization");
  });

  it("can be reached with Tab and opened with Enter or a click", async () => {
    const user = userEvent.setup();
    const { deal, onOpen, card } = renderCard();
    await user.tab();
    expect(card).toHaveFocus();
    await user.keyboard("{Enter}");
    await user.click(card);
    expect(onOpen.mock.calls).toEqual([[deal], [deal]]);
  });
});
