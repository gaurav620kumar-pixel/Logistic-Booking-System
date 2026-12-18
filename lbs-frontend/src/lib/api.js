const BASE_URL = (
  import.meta.env.VITE_API_URL ||
  "http://localhost:5000/api"
).replace(/\/$/, "");

const TOKEN_KEY = "lbs_token";
const USER_KEY = "lbs_user";

const REQUEST_TIMEOUT = 30000;

// Distinguish consecutive authentication sessions.
let sessionVersion = 0;

export const advanceSession = () => {
  sessionVersion += 1;
  return sessionVersion;
};

export const getSessionVersion = () => sessionVersion;

const getToken = () => {
  return localStorage.getItem(TOKEN_KEY);
};

const getHeaders = (hasBody, token) => ({
  Accept: "application/json",

  ...(hasBody
    ? { "Content-Type": "application/json" }
    : {}),

  ...(token
    ? { Authorization: `Bearer ${token}` }
    : {})
});

const createError = (message, status, data = null) => {
  const error = new Error(message);

  error.status = status;
  error.data = data;

  return error;
};

const createStaleSessionError = () => {
  const error = new Error(
    "The authentication session changed while the request was running."
  );

  error.code = "STALE_SESSION";
  error.superseded = true;

  return error;
};

const isCurrentSession = (token, version) => {
  return (
    version === sessionVersion &&
    token === getToken()
  );
};

const handleResponse = async (
  response,
  url,
  requestToken,
  requestVersion
) => {
  const isLoginRequest = url === "/auth/login";

  const contentType =
    response.headers.get("content-type") || "";

  let data = null;
  let invalidResponse = false;

  // Handle unauthorized responses even when the
  // server returns an empty or malformed body.
  if (response.status === 401) {

    if (
      !isLoginRequest &&
      requestToken &&
      isCurrentSession(requestToken, requestVersion)
    ) {
      advanceSession();

      localStorage.removeItem(TOKEN_KEY);
      localStorage.removeItem(USER_KEY);

      window.dispatchEvent(
        new Event("lbs-session-expired")
      );
    }

    throw createError(
      isLoginRequest
        ? "Invalid email or password."
        : "Your session is no longer authorized.",
      401
    );
  }

  if (
    !isLoginRequest &&
    !isCurrentSession(requestToken, requestVersion)
  ) {
    throw createStaleSessionError();
  }

  if (response.status !== 204) {
    const text = await response.text();

    if (text) {
      if (contentType.includes("application/json")) {
        try {
          data = JSON.parse(text);
        } catch {
          invalidResponse = true;
        }
      } else {
        invalidResponse = true;
      }
    }
  }

  // Session may have changed while reading the body.
  if (
    !isLoginRequest &&
    !isCurrentSession(requestToken, requestVersion)
  ) {
    throw createStaleSessionError();
  }

  if (!response.ok) {
    const message =
      typeof data?.error === "string"
        ? data.error
        : `Request failed (${response.status}).`;

    throw createError(
      message,
      response.status,
      data
    );
  }

  if (invalidResponse) {
    throw createError(
      "The server returned an unexpected or invalid response.",
      response.status
    );
  }

  return data;
};

const request = async (
  method,
  url,
  body = undefined
) => {
  const hasBody = body !== undefined;
  const isLoginRequest = url === "/auth/login";

  // Capture the exact session used by this request.
  const requestToken = isLoginRequest
    ? null
    : getToken();

  const requestVersion = getSessionVersion();

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT);

  try {
    const response = await fetch(
      `${BASE_URL}${url}`,
      {
        method,

        headers: getHeaders(
          hasBody,
          requestToken
        ),

        signal: controller.signal,

        cache: "no-store",

        redirect: "error",

        ...(hasBody
          ? { body: JSON.stringify(body) }
          : {})
      }
    );

    return await handleResponse(
      response,
      url,
      requestToken,
      requestVersion
    );

  } catch (error) {

    if (controller.signal.aborted) {
      const timeoutError = new Error(
        method === "GET"
          ? "The server took too long to respond. Please try again."
          : "The request timed out. Refresh and verify its result before retrying."
      );

      timeoutError.code = "REQUEST_TIMEOUT";

      throw timeoutError;
    }

    if (
      !isLoginRequest &&
      !isCurrentSession(requestToken, requestVersion) &&
      error.status !== 401
    ) {
      throw createStaleSessionError();
    }

    // Preserve HTTP, parsing and session errors.
    if (!(error instanceof TypeError)) {
      throw error;
    }

    const networkError = new Error(
      method === "GET"
        ? "Unable to connect to the server. Check your connection and try again."
        : "Connection failed. Refresh and verify whether the operation succeeded before retrying."
    );

    networkError.code = "NETWORK_ERROR";
    networkError.cause = error;

    throw networkError;

  } finally {
    clearTimeout(timeout);
  }
};

// Revoke a specific captured session independently of
// the current browser authentication state.
export const revokeSession = async (token) => {

  if (
    typeof token !== "string" ||
    !token.trim()
  ) {
    return true;
  }

  const controller = new AbortController();

  const timeout = setTimeout(() => {
    controller.abort();
  }, REQUEST_TIMEOUT);

  try {

    const response = await fetch(
      `${BASE_URL}/auth/logout`,
      {
        method: "POST",

        headers: getHeaders(false, token),

        signal: controller.signal,

        cache: "no-store",

        redirect: "error",

        keepalive: true
      }
    );

    // 204 confirms revocation.
    // 401 means this session is already unauthorized.
    return (
      response.status === 204 ||
      response.status === 401
    );

  } catch {

    return false;

  } finally {

    clearTimeout(timeout);
  }
};

export const api = {
  get: (url) =>
    request("GET", url),

  post: (url, data) =>
    request("POST", url, data),

  put: (url, data) =>
    request("PUT", url, data),

  delete: (url) =>
    request("DELETE", url)
};