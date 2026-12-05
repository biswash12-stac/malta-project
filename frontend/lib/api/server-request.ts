// Server-side reads that carry the user's session. Kept free of Next.js imports so it can be tested;
// Server Components should use serverApiGet from ./server.ts, which supplies the request's cookies.
//
// No `import "server-only"` here, on purpose: that import only resolves inside a Next.js build, so it
// would stop Node's test runner from loading this file. The restriction lives in ./server.ts, the
// only entry point for pages. Importing this file into browser code by mistake leaks nothing:
// browsers drop a Cookie header set by fetch, and httpOnly cookies can't be read by scripts.

import { sendApiRequest } from "./client.ts";

// Only the short-lived access cookie is forwarded. The refresh cookie is scoped by the backend to
// /api/v1/auth and is renewed by the browser, never by the Next.js server.
export const FORWARDED_COOKIE_NAMES: readonly string[] = ["access_token"];

// The backend's tokens are JWTs: base64url segments joined by dots. Any other value is dropped
// instead of being copied into a header.
const SAFE_COOKIE_VALUE = /^[A-Za-z0-9._~+/=-]+$/;

export type RequestCookie = { name: string; value: string };

export const forwardedCookieHeader = (cookies: readonly RequestCookie[]): string | undefined => {
  const pairs = cookies
    .filter(({ name, value }) => FORWARDED_COOKIE_NAMES.includes(name) && SAFE_COOKIE_VALUE.test(value))
    .map(({ name, value }) => `${name}=${value}`);
  return pairs.length > 0 ? pairs.join("; ") : undefined;
};

// GET only. Writes go from the browser, where the backend's Origin check applies; a server request
// sends no Origin, so forwarding a session on a write would bypass that check.
// The URL is always built from NEXT_PUBLIC_API_URL, so the cookie can't reach another origin.
export const apiGetWithCookies = <T>(
  path: string,
  cookies: readonly RequestCookie[],
  signal?: AbortSignal
): Promise<T> => {
  const headers = new Headers({ Accept: "application/json" });
  const cookie = forwardedCookieHeader(cookies);
  if (cookie) headers.set("Cookie", cookie);

  return sendApiRequest<T>(path, {
    method: "GET",
    headers,
    credentials: "omit",
    cache: "no-store",
    // The API never redirects. Refusing redirects keeps the forwarded cookie on the API origin.
    redirect: "error",
    signal,
  });
};
