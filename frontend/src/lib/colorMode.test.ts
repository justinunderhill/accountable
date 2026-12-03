import { afterEach, describe, expect, it, vi } from "vitest";
import { currentColorMode, setColorMode } from "./colorMode";

const savedModes = () => Object.values({ ...localStorage });

afterEach(() => {
  vi.restoreAllMocks();
  delete document.documentElement.dataset.colorMode;
  localStorage.clear();
});

describe("color mode", () => {
  it("is light when nothing has been set", () => {
    expect(currentColorMode()).toBe("light");
  });

  it("changes the page and saves the choice each time", () => {
    setColorMode("dark");
    expect(currentColorMode()).toBe("dark");
    expect(document.documentElement).toHaveAttribute("data-color-mode", "dark");
    expect(savedModes()).toEqual(["dark"]);

    setColorMode("light");
    expect(currentColorMode()).toBe("light");
    expect(document.documentElement).not.toHaveAttribute("data-color-mode");
    expect(savedModes()).toEqual(["light"]);
  });

  it("still changes when saving fails", () => {
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Storage is full", "QuotaExceededError");
    });
    setColorMode("dark");
    expect(currentColorMode()).toBe("dark");
    expect(savedModes()).toEqual([]);
  });
});
