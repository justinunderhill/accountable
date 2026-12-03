import { DndContext } from "@dnd-kit/core";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Deal, Stage } from "../../api/types";
import { aDeal } from "../../test/data";
import { renderWithApp } from "../../test/render";
import { Column } from "./Column";

function renderColumn(stage: Stage, deals: Deal[]) {
  const onAdd = vi.fn();
  const onOpen = vi.fn();
  renderWithApp(
    <DndContext>
      <Column stage={stage} deals={deals} onAdd={onAdd} onOpen={onOpen} />
    </DndContext>,
  );
  return { onAdd, onOpen };
}

const cards = () => screen.queryAllByRole("button", { name: /, \$/ });

describe("Column", () => {
  it("counts every Won deal but shows the 100 most recent, with a link to the rest", () => {
    const deals = Array.from({ length: 120 }, (_, i) => aDeal({ id: i + 1, stage: "won", value_cents: 100_000 }));
    renderColumn("won", deals);
    expect(cards()).toHaveLength(100);
    expect(screen.getByLabelText("120 deals")).toBeInTheDocument();
    expect(screen.getByTestId("column-total")).toHaveTextContent("$120,000");
    expect(screen.getByRole("link", { name: /All 120 won deals/ })).toHaveAttribute("href", "/deals?stage=won");
  });

  it("says an empty column can be dropped on", () => {
    renderColumn("new", []);
    expect(screen.getByText("Drop a deal here")).toBeInTheDocument();
    expect(cards()).toHaveLength(0);
  });

  it("asks for a new deal in its own stage", async () => {
    const { onAdd } = renderColumn("proposal", []);
    await userEvent.setup().click(screen.getByRole("button", { name: "Add a deal in Proposal" }));
    expect(onAdd).toHaveBeenCalledExactlyOnceWith("proposal");
  });
});
