import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { currentColorMode, setColorMode, type ColorMode } from "../../lib/colorMode";

/** Switches between light and dark mode. It names the mode it switches to. */
export function ModeToggle() {
  const [mode, setMode] = useState<ColorMode>(currentColorMode);
  const next = mode === "dark" ? "light" : "dark";
  const Icon = next === "dark" ? Moon : Sun;

  const switchMode = () => {
    setColorMode(next);
    setMode(next);
  };

  return (
    <button type="button" className="mode-toggle" aria-label={`Switch to ${next} mode`} onClick={switchMode}>
      <Icon size={20} aria-hidden="true" />
      {next === "dark" ? "Dark" : "Light"}
    </button>
  );
}
