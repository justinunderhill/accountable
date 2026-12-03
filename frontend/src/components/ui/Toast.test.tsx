import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ToastProvider, useToast } from "./Toast";

function Buttons() {
  const toast = useToast();
  return (
    <>
      <button onClick={() => toast.success("Deal saved")}>Save</button>
      <button onClick={() => toast.error("That didn't save.")}>Fail</button>
    </>
  );
}

describe("toasts", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    render(
      <ToastProvider>
        <Buttons />
      </ToastProvider>,
    );
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it("shows a confirmation for 4 seconds", () => {
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    wait(3_500);
    expect(screen.getByText("Deal saved")).toBeInTheDocument();
    wait(1_000);
    expect(screen.queryByText("Deal saved")).not.toBeInTheDocument();
  });

  it("keeps an error until it's dismissed", () => {
    fireEvent.click(screen.getByRole("button", { name: "Fail" }));
    wait(60_000);
    expect(screen.getByText("That didn't save.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(screen.queryByText("That didn't save.")).not.toBeInTheDocument();
  });
});
