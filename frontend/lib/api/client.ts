// Browser-safe API client. Talks only to the backend origin in NEXT_PUBLIC_API_URL, under /api/v1.
// Sessions are httpOnly cookies set by the backend: this code never reads or stores them, and in
// the browser it only asks fetch to include them (credentials: "include").
// Contract: backend/API.md. Server-side reads with the user's cookie are in ./server.ts.

import type { ApiErrorBody, ApiSuccess } from "@/types/api";

export const API_PREFIX = "/api/v1";

// Codes this client adds for failures that never reached, or didn't come from, the backend.
export const NETWORK_ERROR = "NETWORK_ERROR";
export const INVALID_RESPONSE = "INVALID_RESPONSE";

export class ApiError extends Error {
  readonly status: number; // HTTP status; 0 when no response arrived
  readonly code: string; // the backend's error code, or one of the client codes above
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

// The literal process.env.NEXT_PUBLIC_API_URL is replaced at build time in browser bundles.
// It must be an origin only, such as http://localhost:4000: the /api/v1 prefix is added here.
export const getApiOrigin = (): string => {
  const raw = process.env.NEXT_PUBLIC_API_URL;
  let url: URL;
  try {
    url = new URL(raw ?? "");
  } catch {
    throw new Error("NEXT_PUBLIC_API_URL is missing or not a valid URL");
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("NEXT_PUBLIC_API_URL must use http or https");
  }
  if (url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    throw new Error("NEXT_PUBLIC_API_URL must be an origin only, such as http://localhost:4000");
  }
  return url.origin;
};

// Paths are relative to /api/v1 and must start with a single "/". Anything that could point at
// another origin, or climb out of /api/v1 (including encoded dots), is refused before any request.
export const buildApiUrl = (path: string): URL => {
  const origin = getApiOrigin();
  if (!/^\/(?!\/)[^\\\s]*$/.test(path)) {
    throw new Error(`Invalid API path: ${path}`);
  }
  const url = new URL(`${API_PREFIX}${path}`, origin);
  if (url.origin !== origin || !url.pathname.startsWith(`${API_PREFIX}/`)) {
    throw new Error(`Invalid API path: ${path}`);
  }
  return url;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

const isSuccess = (body: unknown): body is ApiSuccess<unknown> =>
  isRecord(body) && body.success === true && "data" in body;

const isError = (body: unknown): body is ApiErrorBody =>
  isRecord(body) &&
  body.success === false &&
  isRecord(body.error) &&
  typeof body.error.code === "string" &&
  typeof body.error.message === "string";

const GENERIC_ERROR = "Something went wrong. Please try again.";

// The message to show a user. Validation errors show their first field message
// (details: { field: ["reason"] }, or _form for the input as a whole). Errors that didn't come
// from this client get the fallback, so internal error text never reaches the page.
export const apiErrorMessage = (err: unknown, fallback = GENERIC_ERROR): string => {
  if (!(err instanceof ApiError)) return fallback;
  if (err.code === "VALIDATION_ERROR" && isRecord(err.details)) {
    for (const [field, messages] of Object.entries(err.details)) {
      if (Array.isArray(messages) && typeof messages[0] === "string") {
        if (field === "_form") return messages[0];
        return `${field.charAt(0).toUpperCase()}${field.slice(1)}: ${messages[0]}`;
      }
    }
  }
  return err.message;
};

const invalidResponse = (status: number) =>
  new ApiError(status, INVALID_RESPONSE, "The server sent an unexpected response.");

// Shared by the browser and server helpers. Returns `data` from a success envelope, and throws an
// ApiError for everything else. An aborted request is rethrown as it is.
export const sendApiRequest = async <T>(path: string, init: RequestInit): Promise<T> => {
  const url = buildApiUrl(path);

  // The body is read inside the same try: a connection can drop, or the caller abort, mid-download.
  let res: Response;
  let text: string;
  try {
    res = await fetch(url.toString(), init);
    text = await res.text();
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") throw err;
    throw new ApiError(0, NETWORK_ERROR, "Could not reach the server. Check your connection and try again.");
  }

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    throw invalidResponse(res.status);
  }

  if (res.ok && isSuccess(body)) return body.data as T;
  if (!res.ok && isError(body)) {
    const { code, message, details } = body.error;
    throw new ApiError(res.status, code, message, details);
  }
  throw invalidResponse(res.status);
};

export type ApiFetchOptions = {
  method?: "GET" | "POST" | "PATCH" | "PUT" | "DELETE";
  body?: unknown; // sent as JSON
  headers?: Record<string, string>; // e.g. Idempotency-Key
  signal?: AbortSignal;
  // false: a 401 is final, with no refresh attempt (e.g. a visitor who has never logged in).
  refresh?: boolean;
};

// Auth routes answer 401 for a wrong password or code, or are part of the session flow themselves,
// so a 401 from them is final and never triggers a refresh (backend/API.md → Sessions).
const NO_REFRESH_PATHS = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/refresh",
  "/auth/logout",
  "/auth/google",
  "/auth/2fa/validate",
  "/auth/forgot-password",
  "/auth/reset-password",
]);

const sessionExpiredHandlers = new Set<() => void>();

// Called when a refresh is refused (401 or 403), i.e. the user is no longer logged in. A refresh that
// fails for another reason (network, 429, 5xx) leaves the session alone. Returns an unsubscribe function.
export const onSessionExpired = (handler: () => void): (() => void) => {
  sessionExpiredHandlers.add(handler);
  return () => {
    sessionExpiredHandlers.delete(handler);
  };
};

// One refresh at a time: parallel requests that all got a 401 wait for the same one, because the
// backend rotates the refresh cookie and treats a reused one as theft.
type RefreshOutcome = { ok: true } | { ok: false; ended: boolean; error: unknown };

let refreshing: Promise<RefreshOutcome> | null = null;

const refreshSession = (): Promise<RefreshOutcome> => {
  refreshing ??= sendApiRequest("/auth/refresh", {
    method: "POST",
    headers: { Accept: "application/json" },
    credentials: "include",
  })
    .then(
      (): RefreshOutcome => ({ ok: true }),
      (error: unknown): RefreshOutcome => ({
        ok: false,
        ended: error instanceof ApiError && (error.status === 401 || error.status === 403),
        error,
      })
    )
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
};

// For Client Components and other browser code. It's async so that every failure, including invalid
// input (a bad header value, a body JSON can't serialise), is a rejected promise, never a sync throw.
// After a 401 it refreshes the session once and retries the request once.
export const apiFetch = async <T>(path: string, options: ApiFetchOptions = {}): Promise<T> => {
  const { method = "GET", body, headers, signal, refresh = true } = options;
  if (method === "GET" && body !== undefined) {
    // fetch would refuse it too, but as a TypeError this client would report as NETWORK_ERROR.
    throw new TypeError("A GET request can't have a body. Put the values in the query string.");
  }
  const requestHeaders = new Headers(headers);
  requestHeaders.set("Accept", "application/json");
  if (body !== undefined) requestHeaders.set("Content-Type", "application/json");

  const init: RequestInit = {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: "include",
    signal,
  };

  try {
    return await sendApiRequest<T>(path, init);
  } catch (err) {
    const refreshable =
      refresh && err instanceof ApiError && err.status === 401 && !NO_REFRESH_PATHS.has(path.split("?")[0]);
    if (!refreshable) throw err;

    const outcome = await refreshSession();
    if (outcome.ok) return sendApiRequest<T>(path, init);
    if (outcome.ended) {
      sessionExpiredHandlers.forEach((handler) => handler());
      throw err;
    }
    throw outcome.error; // e.g. RATE_LIMITED or NETWORK_ERROR: the session may still be valid
  }
};
