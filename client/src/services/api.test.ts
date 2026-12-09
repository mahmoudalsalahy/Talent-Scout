import { describe, it, expect, vi, beforeEach } from "vitest";

const getToken = vi.fn<() => string | null>();
const clearAuth = vi.fn();

vi.mock("../config/authStorage", () => ({
  authStorage: {
    getToken: () => getToken(),
    clearAuth: () => clearAuth(),
  },
}));

import { apiFetch } from "./api";

type MockRes = {
  ok: boolean;
  status: number;
  contentType?: string | null;
  body: unknown;
};

function mockFetch({ ok, status, contentType = "application/json", body }: MockRes) {
  const res = {
    ok,
    status,
    headers: {
      get: (key: string) =>
        key.toLowerCase() === "content-type" ? contentType ?? null : null,
    },
    json: async () => body,
    text: async () => (typeof body === "string" ? body : JSON.stringify(body)),
  };
  const fn = vi.fn().mockResolvedValue(res);
  global.fetch = fn as unknown as typeof fetch;
  return fn;
}

beforeEach(() => {
  getToken.mockReset();
  clearAuth.mockReset();
});

describe("apiFetch headers", () => {
  it("injects a Bearer Authorization header when a token exists", async () => {
    getToken.mockReturnValue("tok123");
    const fetchFn = mockFetch({ ok: true, status: 200, body: { ok: 1 } });

    await apiFetch("/api/secure");

    const [, init] = fetchFn.mock.calls[0];
    const headers = init.headers as Headers;
    expect(headers.get("Authorization")).toBe("Bearer tok123");
    expect(headers.get("Content-Type")).toBe("application/json");
  });

  it("omits the Authorization header when there is no token", async () => {
    getToken.mockReturnValue(null);
    const fetchFn = mockFetch({ ok: true, status: 200, body: {} });

    await apiFetch("/api/public");

    const [, init] = fetchFn.mock.calls[0];
    expect((init.headers as Headers).get("Authorization")).toBeNull();
  });

  it("does not force JSON content-type for FormData bodies", async () => {
    getToken.mockReturnValue(null);
    const fetchFn = mockFetch({ ok: true, status: 200, body: {} });

    await apiFetch("/api/upload", { method: "POST", body: new FormData() });

    const [, init] = fetchFn.mock.calls[0];
    expect((init.headers as Headers).get("Content-Type")).toBeNull();
  });
});

describe("apiFetch responses", () => {
  it("returns parsed JSON on success", async () => {
    getToken.mockReturnValue(null);
    mockFetch({ ok: true, status: 200, body: { hello: "world" } });

    await expect(apiFetch("/api/x")).resolves.toEqual({ hello: "world" });
  });

  it("throws an Error carrying status and server message", async () => {
    getToken.mockReturnValue(null);
    mockFetch({ ok: false, status: 400, body: { message: "Bad input" } });

    await expect(apiFetch("/api/x")).rejects.toMatchObject({
      message: "Bad input",
      status: 400,
    });
  });

  it("extracts express-validator error arrays into the message", async () => {
    getToken.mockReturnValue(null);
    mockFetch({
      ok: false,
      status: 422,
      body: { errors: [{ msg: "email is invalid" }, { msg: "name required" }] },
    });

    await expect(apiFetch("/api/x")).rejects.toThrowError(
      /email is invalid[\s\S]*name required/
    );
  });

  it("clears auth on a 401 response", async () => {
    getToken.mockReturnValue("expired");
    // Stub window with pathname on /login so the redirect branch is skipped.
    vi.stubGlobal("window", { location: { pathname: "/login", href: "" } });
    mockFetch({ ok: false, status: 401, body: { message: "Unauthorized" } });

    await expect(apiFetch("/api/secure")).rejects.toMatchObject({ status: 401 });
    expect(clearAuth).toHaveBeenCalledTimes(1);

    vi.unstubAllGlobals();
  });
});
