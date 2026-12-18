import {
  describe,
  it,
  expect,
  vi,
  beforeEach,
  afterEach
} from "vitest";

import {
  revokeSession,
  advanceSession,
  getSessionVersion
} from "../lib/api";

function createMemoryStorage(): Storage {

  const values = new Map<string, string>();

  return {
    get length() {
      return values.size;
    },

    clear() {
      values.clear();
    },

    getItem(key: string) {
      return values.get(key) ?? null;
    },

    key(index: number) {
      return Array.from(values.keys())[index] ?? null;
    },

    removeItem(key: string) {
      values.delete(key);
    },

    setItem(key: string, value: string) {
      values.set(String(key), String(value));
    }
  };
}

describe("Server-side session revocation", () => {

  const fetchMock = vi.fn();

  beforeEach(() => {

    vi.stubGlobal(
      "localStorage",
      createMemoryStorage()
    );

    fetchMock.mockReset();

    vi.stubGlobal("fetch", fetchMock);

    advanceSession();
  });

  afterEach(() => {

    vi.useRealTimers();

    localStorage.clear();

    vi.unstubAllGlobals();
  });

  it("01 - successful logout sends captured JWT", async () => {

    fetchMock.mockResolvedValue(
      new Response(null, { status: 204 })
    );

    const result = await revokeSession("old-token");

    expect(result).toBe(true);

    expect(fetchMock).toHaveBeenCalledTimes(1);

    const [url, options] = fetchMock.mock.calls[0];

    expect(url).toMatch(/\/auth\/logout$/);

    expect(options.method).toBe("POST");

    expect(options.headers.Authorization)
      .toBe("Bearer old-token");

    expect(options.cache).toBe("no-store");

    expect(options.redirect).toBe("error");
  });

  it("02 - already unauthorized session is handled", async () => {

    fetchMock.mockResolvedValue(
      new Response(null, { status: 401 })
    );

    expect(
      await revokeSession("expired-token")
    ).toBe(true);
  });

  it("03 - backend failure does not confirm revocation", async () => {

    fetchMock.mockResolvedValue(
      new Response(null, { status: 503 })
    );

    expect(
      await revokeSession("old-token")
    ).toBe(false);
  });

  it("04 - network failure does not confirm revocation", async () => {

    fetchMock.mockRejectedValue(
      new TypeError("Network unavailable")
    );

    expect(
      await revokeSession("old-token")
    ).toBe(false);
  });

  it("05 - missing token avoids unnecessary request", async () => {

    expect(await revokeSession("")).toBe(true);

    expect(await revokeSession(null)).toBe(true);

    expect(await revokeSession("   ")).toBe(true);

    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("06 - delayed logout success preserves newer session", async () => {

    let complete!: (response: Response) => void;

    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => {
        complete = resolve;
      })
    );

    localStorage.setItem("lbs_token", "old-token");

    const pending = revokeSession("old-token");

    advanceSession();

    localStorage.setItem("lbs_token", "new-token");

    localStorage.setItem(
      "lbs_user",
      JSON.stringify({
        id: "new-user",
        role: "admin"
      })
    );

    const version = getSessionVersion();

    complete(
      new Response(null, { status: 204 })
    );

    expect(await pending).toBe(true);

    expect(localStorage.getItem("lbs_token"))
      .toBe("new-token");

    expect(
      JSON.parse(localStorage.getItem("lbs_user")!).id
    ).toBe("new-user");

    expect(getSessionVersion()).toBe(version);

    expect(
      fetchMock.mock.calls[0][1].headers.Authorization
    ).toBe("Bearer old-token");
  });

  it("07 - delayed logout 401 preserves newer session", async () => {

    let complete!: (response: Response) => void;

    fetchMock.mockImplementation(
      () => new Promise<Response>((resolve) => {
        complete = resolve;
      })
    );

    const pending = revokeSession("old-token");

    advanceSession();

    localStorage.setItem("lbs_token", "new-token");

    localStorage.setItem("lbs_user", "new-user-data");

    const version = getSessionVersion();

    complete(
      new Response(null, { status: 401 })
    );

    expect(await pending).toBe(true);

    expect(localStorage.getItem("lbs_token"))
      .toBe("new-token");

    expect(localStorage.getItem("lbs_user"))
      .toBe("new-user-data");

    expect(getSessionVersion()).toBe(version);
  });

  it("08 - logout timeout does not confirm revocation", async () => {

    vi.useFakeTimers();

    fetchMock.mockImplementation(
      (_url, options) =>
        new Promise<Response>((_resolve, reject) => {

          options.signal.addEventListener(
            "abort",
            () => reject(
              new DOMException("Aborted", "AbortError")
            ),
            { once: true }
          );
        })
    );

    const pending = revokeSession("old-token");

    await vi.advanceTimersByTimeAsync(30001);

    expect(await pending).toBe(false);

    expect(
      fetchMock.mock.calls[0][1].signal.aborted
    ).toBe(true);
  });
});