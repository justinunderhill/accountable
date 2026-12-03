import { describe, expect, it, vi } from "vitest";
import { ApiError, api } from "./client";

function answerWith(body: string | null, status = 200) {
  const fetchMock = vi.fn(async () => new Response(body, { status }));
  vi.stubGlobal("fetch", fetchMock);
  return fetchMock;
}

async function errorFrom(call: Promise<unknown>): Promise<ApiError> {
  const error = await call.then(
    () => null,
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(ApiError);
  return error as ApiError;
}

describe("api", () => {
  it("returns the JSON the server sends", async () => {
    answerWith('[{"id":1}]');
    expect(await api.get("/contacts")).toEqual([{ id: 1 }]);
  });

  it("sends a body as JSON, and no body with a get", async () => {
    const fetchMock = answerWith("{}");
    await api.patch("/deals/5", { name: "Store refit" });
    expect(fetchMock).toHaveBeenLastCalledWith("/api/deals/5", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: '{"name":"Store refit"}',
    });
    await api.get("/deals");
    expect(fetchMock).toHaveBeenLastCalledWith("/api/deals", { method: "GET", headers: undefined, body: undefined });
  });

  it("accepts a delete's empty answer", async () => {
    answerWith(null, 204);
    expect(await api.delete("/deals/5")).toBeUndefined();
  });

  it("gives the server's message and its message for each field", async () => {
    answerWith('{"detail":"Some fields need fixing.","errors":{"name":"Enter a name."}}', 422);
    const error = await errorFrom(api.post("/contacts", {}));
    expect(error.status).toBe(422);
    expect(error.message).toBe("Some fields need fixing.");
    expect(error.fieldErrors).toEqual({ name: "Enter a name." });
  });

  it("gives a plain message when the server's error isn't JSON or has no message", async () => {
    answerWith("<h1>Bad gateway</h1>", 502);
    expect((await errorFrom(api.get("/deals"))).message).toBe("Something went wrong. Please try again.");

    answerWith('{"detail":[{"msg":"not for people"}]}', 500);
    const error = await errorFrom(api.get("/deals"));
    expect(error.message).toBe("Something went wrong. Please try again.");
    expect(error.fieldErrors).toEqual({});
  });

  it("says when the server can't be reached", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
    const error = await errorFrom(api.get("/deals"));
    expect(error.status).toBe(0);
    expect(error.message).toBe("Accountable's server isn't answering. Check that it's still running.");
  });
});
