import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { SearchSelect, type Option } from "./SearchSelect";

const CITIES: Option[] = [
  { value: 1, label: "Boston", hint: "Massachusetts" },
  { value: 2, label: "Austin", hint: "Texas" },
  { value: 3, label: "Chicago" },
];

function CityPicker({ options = CITIES, initial = null }: { options?: Option[]; initial?: number | null }) {
  const [value, setValue] = useState<number | null>(initial);
  return (
    <>
      <label htmlFor="city">City</label>
      <SearchSelect id="city" value={value} onChange={setValue} options={options} placeholder="Pick a city" clearable />
    </>
  );
}

const trigger = () => screen.getByLabelText("City");
const searchBox = () => screen.getByPlaceholderText("Type to search");

describe("SearchSelect", () => {
  it("puts the focus in the search box when it opens, so you can type straight away", async () => {
    const user = userEvent.setup();
    render(<CityPicker />);
    await user.click(trigger());
    await waitFor(() => expect(searchBox()).toHaveFocus());
    await user.keyboard("aus");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    expect(screen.getByRole("option")).toHaveTextContent("Austin");
  });

  it("points to its list for screen readers, only while it's open", async () => {
    const user = userEvent.setup();
    render(<CityPicker />);
    const button = trigger();
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("aria-controls");

    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    expect(button).toHaveAttribute("aria-controls", screen.getByRole("listbox").id);

    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).not.toHaveAttribute("aria-controls");

    // The list is a new one each time.
    await user.click(button);
    expect(button).toHaveAttribute("aria-controls", screen.getByRole("listbox").id);
  });

  it("picks with the keyboard, then gives the focus back", async () => {
    const user = userEvent.setup();
    render(<CityPicker />);
    await user.tab();
    await user.keyboard("{Enter}");
    await waitFor(() => expect(searchBox()).toHaveFocus());
    await user.keyboard("{ArrowDown}{Enter}");
    expect(trigger()).toHaveTextContent("Austin");
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
    await waitFor(() => expect(trigger()).toHaveFocus());
  });

  it("finds options by their hint too, and says when nothing matches", async () => {
    const user = userEvent.setup();
    render(<CityPicker />);
    await user.click(trigger());
    await user.type(searchBox(), "TEXAS");
    expect(screen.getByRole("option")).toHaveTextContent("Austin");
    await user.type(searchBox(), "zzz");
    expect(screen.getByText("Nothing matches.")).toBeInTheDocument();
  });

  it("starts a new search each time it opens", async () => {
    const user = userEvent.setup();
    render(<CityPicker />);
    await user.click(trigger());
    await user.type(searchBox(), "austin");
    await user.keyboard("{Escape}");
    await user.click(trigger());
    expect(searchBox()).toHaveValue("");
    expect(screen.getAllByRole("option")).toHaveLength(3);
  });

  it("can be cleared once something is picked", async () => {
    const user = userEvent.setup();
    render(<CityPicker initial={3} />);
    expect(trigger()).toHaveTextContent("Chicago");
    await user.click(screen.getByRole("button", { name: "Clear" }));
    expect(trigger()).toHaveTextContent("Pick a city");
    expect(screen.queryByRole("button", { name: "Clear" })).not.toBeInTheDocument();
  });

  it("shows the first 50 matches, and searches them all", async () => {
    const user = userEvent.setup();
    const many = Array.from({ length: 80 }, (_, i) => ({ value: i + 1, label: `Town ${i + 1}` }));
    render(<CityPicker options={many} />);
    await user.click(trigger());
    expect(screen.getAllByRole("option")).toHaveLength(50);
    await user.type(searchBox(), "town 77");
    expect(screen.getByRole("option")).toHaveTextContent("Town 77");
  });
});
