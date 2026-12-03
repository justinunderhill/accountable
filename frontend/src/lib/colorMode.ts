export type ColorMode = "light" | "dark";

// index.html reads the same key before the first paint, so change both together.
const STORAGE_KEY = "accountable-color-mode";

/** The mode the page is in. index.html sets the saved one before the app starts. */
export function currentColorMode(): ColorMode {
  return document.documentElement.dataset.colorMode === "dark" ? "dark" : "light";
}

/** Switch the page to a mode, and remember it for the next visit. */
export function setColorMode(mode: ColorMode) {
  if (mode === "dark") document.documentElement.dataset.colorMode = "dark";
  else delete document.documentElement.dataset.colorMode;
  try {
    localStorage.setItem(STORAGE_KEY, mode);
  } catch {
    // Storage can be blocked or full. The switch still holds until the page is reloaded.
  }
}
