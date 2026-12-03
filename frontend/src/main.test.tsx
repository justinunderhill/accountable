import { act, screen } from "@testing-library/react";
import { expect, it } from "vitest";
import { fakeApi } from "./test/render";

it("starts the app in the page's root element", async () => {
  fakeApi({});
  document.body.innerHTML = '<div id="root"></div>';
  await act(() => import("./main"));
  expect(await screen.findByRole("navigation", { name: "Main" })).toBeInTheDocument();
});
