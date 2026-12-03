import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { currentColorMode, setColorMode } from "../../lib/colorMode";
import { ModeToggle } from "./ModeToggle";

afterEach(() => {
  setColorMode("light");
  localStorage.clear();
});

describe("ModeToggle", () => {
  it("offers dark mode in light mode", () => {
    render(<ModeToggle />);
    expect(screen.getByRole("button", { name: "Switch to dark mode" })).toHaveTextContent(/^Dark$/);
  });

  it("offers light mode in dark mode", () => {
    setColorMode("dark");
    render(<ModeToggle />);
    expect(screen.getByRole("button", { name: "Switch to light mode" })).toHaveTextContent(/^Light$/);
  });

  it("switches the mode and its label with a click, Enter or Space", async () => {
    const user = userEvent.setup();
    render(<ModeToggle />);
    const toggle = screen.getByRole("button");

    await user.click(toggle);
    expect(currentColorMode()).toBe("dark");
    expect(toggle).toHaveTextContent(/^Light$/);

    await user.keyboard("{Enter}");
    expect(currentColorMode()).toBe("light");
    expect(toggle).toHaveTextContent(/^Dark$/);

    await user.keyboard(" ");
    expect(currentColorMode()).toBe("dark");
    expect(toggle).toHaveTextContent(/^Light$/);
  });
});
