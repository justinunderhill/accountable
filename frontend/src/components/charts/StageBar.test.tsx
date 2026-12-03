import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Dashboard } from "../../api/types";
import { StageBar } from "./StageBar";

const ROWS: Dashboard["open_by_stage"] = [
  { stage: "new", value_cents: 5_000_000, count: 2 },
  { stage: "proposal", value_cents: 0, count: 0 },
];

describe("StageBar", () => {
  it("describes the split in words, so it doesn't rely on color", () => {
    render(<StageBar rows={ROWS} />);
    expect(screen.getByRole("img", { name: "Open pipeline by stage: New $50,000, Proposal $0" })).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "New$50,0002 deals",
      "Proposal$00 deals",
    ]);
  });

  it("leaves the legend out of the thin version", () => {
    render(<StageBar rows={ROWS} compact />);
    expect(screen.getByRole("img", { name: /New \$50,000/ })).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
  });
});
