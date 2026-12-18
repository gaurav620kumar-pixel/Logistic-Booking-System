// @vitest-environment jsdom

import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi
} from "vitest";

import {
  api,
  advanceSession
} from "../lib/api";

const TOKEN_KEY = "lbs_token";
const USER_KEY = "lbs_user";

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
      return values.get(String(key)) ?? null;
    },

    setItem(key: string, value: string) {
      values.set(String(key), String(value));
    },

    removeItem(key: string) {
      values.delete(String(key));
    },

    key(index: number) {
      return Array.from(values.keys())[index] ?? null;
    }

  };
}

function startSession(token = "synthetic-token-a") {
  advanceSession();

  localStorage.setItem(TOKEN_KEY, token);

  localStorage.setItem(
    USER_KEY,
    JSON.stringify({
      id: "synthetic-user",
      role: "faculty"
    })
  );
}

function jsonResponse(status, data) {
  return new Response(
    JSON.stringify(data),
    {
      status,
      headers: {
        "Content-Type": "application/json"
      }
    }
  );
}

function deferred() {
  let resolve;
  let reject;

  const promise = new Promise((res, rej) => {
    resolve = res;
    reject = rej;
  });

  return {
    promise,
    resolve,
    reject
  };
}

describe("LBS API session security", () => {

  let fetchMock;
  let expiredListener;

  beforeEach(() => {

    vi.stubGlobal(
      "localStorage",
      createMemoryStorage()
    );

    localStorage.clear();

    advanceSession();

    fetchMock = vi.fn();

    vi.stubGlobal("fetch", fetchMock);

    expiredListener = vi.fn();

    window.addEventListener(
      "lbs-session-expired",
      expiredListener
    );

  });

  afterEach(() => {

    window.removeEventListener(
      "lbs-session-expired",
      expiredListener
    );

    vi.useRealTimers();

    localStorage?.clear();

    advanceSession();

    vi.unstubAllGlobals();

    vi.restoreAllMocks();

  });

  it("01 - clears current session on HTTP 401", async () => {

    startSession();

    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, {
        error: "Unauthorized"
      })
    );

    await expect(
      api.get("/auth/me")
    ).rejects.toMatchObject({
      status: 401
    });

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();

    expect(localStorage.getItem(USER_KEY)).toBeNull();

    expect(expiredListener).toHaveBeenCalledTimes(1);

  });

  it("02 - preserves new session after stale HTTP 401", async () => {

    startSession("synthetic-token-a");

    const pending = deferred();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const request = api.get("/bookings");

    const assertion = expect(
      request
    ).rejects.toMatchObject({
      status: 401
    });

    startSession("synthetic-token-b");

    pending.resolve(
      jsonResponse(401, {
        error: "Expired"
      })
    );

    await assertion;

    expect(
      localStorage.getItem(TOKEN_KEY)
    ).toBe("synthetic-token-b");

    expect(expiredListener).not.toHaveBeenCalled();

  });

  it("03 - rejects stale successful API response", async () => {

    startSession("synthetic-token-a");

    const pending = deferred();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const request = api.get("/users");

    const assertion = expect(
      request
    ).rejects.toMatchObject({
      code: "STALE_SESSION"
    });

    startSession("synthetic-token-b");

    pending.resolve(
      jsonResponse(200, [
        { id: "synthetic-old-user" }
      ])
    );

    await assertion;

    expect(
      localStorage.getItem(TOKEN_KEY)
    ).toBe("synthetic-token-b");

  });

  it("04 - rejects stale response even when token is identical", async () => {

    startSession("same-synthetic-token");

    const pending = deferred();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const request = api.get("/bookings");

    const assertion = expect(
      request
    ).rejects.toMatchObject({
      code: "STALE_SESSION"
    });

    startSession("same-synthetic-token");

    pending.resolve(
      jsonResponse(200, [])
    );

    await assertion;

  });

  it("05 - failed login does not clear stored session at API layer", async () => {

    startSession();

    fetchMock.mockResolvedValueOnce(
      jsonResponse(401, {
        error: "Invalid credentials"
      })
    );

    await expect(
      api.post("/auth/login", {
        email: "synthetic@example.test",
        password: "synthetic-test-value"
      })
    ).rejects.toMatchObject({
      status: 401
    });

    expect(
      localStorage.getItem(TOKEN_KEY)
    ).toBe("synthetic-token-a");

    expect(expiredListener).not.toHaveBeenCalled();

  });

  it("06 - login does not attach previous JWT", async () => {

    startSession();

    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, {
        token: "synthetic-new-token",
        user: {
          id: "synthetic-user",
          role: "faculty"
        }
      })
    );

    await api.post("/auth/login", {
      email: "synthetic@example.test",
      password: "synthetic-test-value"
    });

    const options = fetchMock.mock.calls[0][1];

    expect(
      options.headers.Authorization
    ).toBeUndefined();

  });

  it("07 - HTTP 403 preserves authenticated session", async () => {

    startSession();

    fetchMock.mockResolvedValueOnce(
      jsonResponse(403, {
        error: "Forbidden"
      })
    );

    await expect(
      api.get("/users")
    ).rejects.toMatchObject({
      status: 403
    });

    expect(
      localStorage.getItem(TOKEN_KEY)
    ).toBe("synthetic-token-a");

    expect(expiredListener).not.toHaveBeenCalled();

  });

  it("08 - malformed HTTP 401 still clears current session", async () => {

    startSession();

    fetchMock.mockResolvedValueOnce(
      new Response(
        "{invalid-json",
        {
          status: 401,
          headers: {
            "Content-Type": "application/json"
          }
        }
      )
    );

    await expect(
      api.get("/auth/me")
    ).rejects.toMatchObject({
      status: 401
    });

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();

    expect(localStorage.getItem(USER_KEY)).toBeNull();

    expect(expiredListener).toHaveBeenCalledTimes(1);

  });

  it("09 - stalled request returns controlled timeout", async () => {

    vi.useFakeTimers();

    startSession();

    fetchMock.mockImplementationOnce(
      (_url, options) =>
        new Promise((_resolve, reject) => {

          options.signal.addEventListener(
            "abort",
            () => reject(
              new DOMException(
                "Aborted",
                "AbortError"
              )
            ),
            { once: true }
          );

        })
    );

    const request = api.get("/bookings");

    const assertion = expect(
      request
    ).rejects.toMatchObject({
      code: "REQUEST_TIMEOUT"
    });

    await vi.advanceTimersByTimeAsync(30001);

    await assertion;

    expect(fetchMock).toHaveBeenCalledTimes(1);

  });

  it("10 - successful request returns expected data", async () => {

    startSession();

    const data = [
      { id: "synthetic-venue" }
    ];

    fetchMock.mockResolvedValueOnce(
      jsonResponse(200, data)
    );

    await expect(
      api.get("/venues")
    ).resolves.toEqual(data);

    const options = fetchMock.mock.calls[0][1];

    expect(
      options.headers.Authorization
    ).toBe("Bearer synthetic-token-a");

    expect(options.cache).toBe("no-store");

    expect(options.redirect).toBe("error");

  });

  it("11 - network failure preserves current session", async () => {

    startSession();

    fetchMock.mockRejectedValueOnce(
      new TypeError("Synthetic network failure")
    );

    await expect(
      api.get("/bookings")
    ).rejects.toMatchObject({
      code: "NETWORK_ERROR"
    });

    expect(
      localStorage.getItem(TOKEN_KEY)
    ).toBe("synthetic-token-a");

    expect(expiredListener).not.toHaveBeenCalled();

  });

  it("12 - failed mutation is not automatically retried", async () => {

    startSession();

    fetchMock.mockRejectedValueOnce(
      new TypeError("Synthetic connection failure")
    );

    await expect(
      api.post("/bookings", {
        purpose: "Synthetic test"
      })
    ).rejects.toMatchObject({
      code: "NETWORK_ERROR"
    });

    expect(fetchMock).toHaveBeenCalledTimes(1);

  });

  it("13 - logout invalidates outstanding successful response", async () => {

    startSession();

    const pending = deferred();

    fetchMock.mockReturnValueOnce(
      pending.promise
    );

    const request = api.get("/notifications");

    const assertion = expect(
      request
    ).rejects.toMatchObject({
      code: "STALE_SESSION"
    });

    advanceSession();

    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);

    pending.resolve(
      jsonResponse(200, [])
    );

    await assertion;

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();

  });

  it("14 - concurrent unauthorized responses expire session only once", async () => {

    startSession();

    const first = deferred();
    const second = deferred();

    fetchMock
      .mockReturnValueOnce(first.promise)
      .mockReturnValueOnce(second.promise);

    const firstRequest = api.get("/bookings");
    const secondRequest = api.get("/notifications");

    const assertions = Promise.all([
      expect(firstRequest).rejects.toMatchObject({
        status: 401
      }),
      expect(secondRequest).rejects.toMatchObject({
        status: 401
      })
    ]);

    first.resolve(
      jsonResponse(401, {})
    );

    second.resolve(
      jsonResponse(401, {})
    );

    await assertions;

    expect(expiredListener).toHaveBeenCalledTimes(1);

    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();

  });

});