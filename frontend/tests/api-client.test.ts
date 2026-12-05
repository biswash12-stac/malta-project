import assert from "node:assert/strict";
import { afterEach, beforeEach, describe, test } from "node:test";

import { ApiError, apiErrorMessage, apiFetch, onSessionExpired } from "../lib/api/client.ts";
import { apiGetWithCookies, forwardedCookieHeader } from "../lib/api/server-request.ts";

const API_ORIGIN = "http://localhost:4000";
const realFetch = globalThis.fetch;
const realApiUrl = process.env.NEXT_PUBLIC_API_URL;

type Call = { url: string; init: RequestInit };
let calls: Call[] = [];

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

const stubFetch = (respond: (call: Call) => Response | Promise<Response>) => {
  globalThis.fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const call = { url: String(input), init };
    calls.push(call);
    return respond(call);
  }) as typeof fetch;
};

const unauthenticated = () =>
  jsonResponse(401, { success: false, error: { code: "UNAUTHENTICATED", message: "Please log in" } });

const headersOf = (call: Call) => new Headers(call.init.headers);

beforeEach(() => {
  calls = [];
  process.env.NEXT_PUBLIC_API_URL = API_ORIGIN;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = realApiUrl;
});

describe("apiFetch (browser)", () => {
  test("returns data from a success response, with the /api/v1 prefix and cookies included", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: { items: [], total: 0 } }));

    const data = await apiFetch<{ items: unknown[]; total: number }>("/products?page=1");

    assert.deepEqual(data, { items: [], total: 0 });
    assert.equal(calls.length, 1);
    assert.equal(calls[0].url, `${API_ORIGIN}/api/v1/products?page=1`);
    assert.equal(calls[0].init.method, "GET");
    assert.equal(calls[0].init.credentials, "include");
    assert.equal(calls[0].init.body, undefined);
    assert.equal(headersOf(calls[0]).get("Accept"), "application/json");
    assert.equal(headersOf(calls[0]).get("Content-Type"), null);
  });

  test("sends a JSON body and extra headers such as Idempotency-Key", async () => {
    stubFetch(() => jsonResponse(201, { success: true, data: { order: { _id: "1" } } }));

    await apiFetch("/orders", {
      method: "POST",
      body: { items: [{ productId: "abc", qty: 2 }] },
      headers: { "Idempotency-Key": "key-1" },
    });

    assert.equal(calls[0].init.method, "POST");
    assert.equal(calls[0].init.body, JSON.stringify({ items: [{ productId: "abc", qty: 2 }] }));
    assert.equal(headersOf(calls[0]).get("Content-Type"), "application/json");
    assert.equal(headersOf(calls[0]).get("Idempotency-Key"), "key-1");
  });

  test("invalid request input rejects the returned promise instead of throwing synchronously", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: null }));
    const circular: Record<string, unknown> = {};
    circular.self = circular;

    const invalidCalls = [
      () => apiFetch("/orders", { method: "POST", body: circular }),
      () => apiFetch("/products", { headers: { "X-Test": "a\nb" } }),
    ];
    for (const call of invalidCalls) {
      let pending: Promise<unknown> | undefined;
      assert.doesNotThrow(() => {
        pending = call();
      });
      await assert.rejects(pending as Promise<unknown>, TypeError);
    }
    assert.equal(calls.length, 0);
  });

  test("a GET request with a body is refused clearly, before any request", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: null }));

    for (const options of [{ body: { a: 1 } }, { method: "GET" as const, body: null }]) {
      await assert.rejects(apiFetch("/products", options), (err: unknown) => {
        assert.ok(err instanceof TypeError);
        assert.ok(!(err instanceof ApiError));
        assert.match(err.message, /GET request can't have a body/);
        return true;
      });
    }
    assert.equal(calls.length, 0);
  });

  test("a success response with null data returns null", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: null }));
    assert.equal(await apiFetch("/auth/logout", { method: "POST" }), null);
  });

  test("throws an ApiError that keeps the backend status, code, message and details", async () => {
    const details = { items: [{ productId: "abc", available: 1 }] };
    stubFetch(() =>
      jsonResponse(409, {
        success: false,
        error: { code: "ITEMS_UNAVAILABLE", message: "Some items are unavailable", details },
      })
    );

    await assert.rejects(apiFetch("/orders", { method: "POST", body: {} }), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.ok(err instanceof Error);
      assert.equal(err.status, 409);
      assert.equal(err.code, "ITEMS_UNAVAILABLE");
      assert.equal(err.message, "Some items are unavailable");
      assert.deepEqual(err.details, details);
      return true;
    });
  });

  test("a network failure becomes an ApiError with status 0 and code NETWORK_ERROR", async () => {
    stubFetch(() => {
      throw new TypeError("fetch failed");
    });

    await assert.rejects(apiFetch("/products"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 0);
      assert.equal(err.code, "NETWORK_ERROR");
      return true;
    });
  });

  test("an aborted request is rethrown unchanged, so callers can ignore it", async () => {
    stubFetch(() => {
      throw new DOMException("The operation was aborted.", "AbortError");
    });

    await assert.rejects(apiFetch("/products"), (err: unknown) => {
      assert.ok(!(err instanceof ApiError));
      assert.equal((err as Error).name, "AbortError");
      return true;
    });
  });

  test("a failure while reading the body is an abort or a network error, not a bad response", async () => {
    const failingBody = (error: Error) => {
      const res = new Response("{}", { status: 200 });
      res.text = () => Promise.reject(error);
      return res;
    };

    stubFetch(() => failingBody(new DOMException("The operation was aborted.", "AbortError")));
    await assert.rejects(apiFetch("/products"), { name: "AbortError" });

    stubFetch(() => failingBody(new TypeError("terminated")));
    await assert.rejects(apiFetch("/products"), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.code, "NETWORK_ERROR");
      assert.equal(err.status, 0);
      return true;
    });
  });

  test("malformed or unexpected responses become INVALID_RESPONSE errors", async () => {
    const cases: Array<[string, () => Response, number]> = [
      ["an HTML error page", () => new Response("<html>Bad gateway</html>", { status: 502 }), 502],
      ["an empty body", () => new Response("", { status: 200 }), 200],
      ["JSON without the envelope", () => jsonResponse(200, { items: [] }), 200],
      ["success without data", () => jsonResponse(200, { success: true }), 200],
      ["an error without a code", () => jsonResponse(400, { success: false, error: { message: "x" } }), 400],
      ["an error envelope with a 200 status", () => jsonResponse(200, { success: false, error: { code: "X", message: "x" } }), 200],
      ["a success envelope with a 500 status", () => jsonResponse(500, { success: true, data: {} }), 500],
    ];

    for (const [name, respond, status] of cases) {
      stubFetch(respond);
      await assert.rejects(apiFetch("/products"), (err: unknown) => {
        assert.ok(err instanceof ApiError, name);
        assert.equal(err.code, "INVALID_RESPONSE", name);
        assert.equal(err.status, status, name);
        return true;
      });
    }
  });

  test("refuses paths that could leave the API origin or the /api/v1 prefix, before any request", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: null }));

    for (const path of [
      "https://evil.example/steal",
      "//evil.example/steal",
      "products",
      "/../admin",
      "/products/../../x",
      "/%2e%2e/admin",
      "\\evil.example",
    ]) {
      await assert.rejects(apiFetch(path), /API path/, path);
    }
    assert.equal(calls.length, 0);
  });

  test("refuses to run without a valid NEXT_PUBLIC_API_URL origin", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: null }));

    for (const value of [undefined, "", "not a url", "ftp://localhost:4000", "http://localhost:4000/api"]) {
      if (value === undefined) delete process.env.NEXT_PUBLIC_API_URL;
      else process.env.NEXT_PUBLIC_API_URL = value;
      await assert.rejects(apiFetch("/products"), /NEXT_PUBLIC_API_URL/, String(value));
    }
    assert.equal(calls.length, 0);
  });

  test("accepts an API origin written with a trailing slash", async () => {
    process.env.NEXT_PUBLIC_API_URL = `${API_ORIGIN}/`;
    stubFetch(() => jsonResponse(200, { success: true, data: 1 }));

    await apiFetch("/health");
    assert.equal(calls[0].url, `${API_ORIGIN}/api/v1/health`);
  });
});

describe("apiErrorMessage", () => {
  test("shows the first field message of a validation error, labelled with its field", () => {
    const err = new ApiError(400, "VALIDATION_ERROR", "Invalid input", {
      password: ["This password is too common"],
    });
    assert.equal(apiErrorMessage(err), "Password: This password is too common");
  });

  test("a whole-form validation message has no label", () => {
    const err = new ApiError(400, "VALIDATION_ERROR", "Invalid input", { _form: ["Send at least one field"] });
    assert.equal(apiErrorMessage(err), "Send at least one field");
  });

  test("other backend errors show their message", () => {
    assert.equal(
      apiErrorMessage(new ApiError(401, "UNAUTHENTICATED", "Invalid email or password")),
      "Invalid email or password"
    );
    assert.equal(apiErrorMessage(new ApiError(400, "VALIDATION_ERROR", "Invalid input")), "Invalid input");
  });

  test("anything that isn't an ApiError gets the fallback, so internal errors aren't shown", () => {
    assert.equal(apiErrorMessage(new TypeError("x is undefined")), "Something went wrong. Please try again.");
    assert.equal(apiErrorMessage("boom", "Could not save"), "Could not save");
  });
});

describe("session refresh (browser)", () => {
  const REFRESH_URL = `${API_ORIGIN}/api/v1/auth/refresh`;

  test("a 401 refreshes the session once, then retries the request", async () => {
    let meCalls = 0;
    stubFetch(({ url }) => {
      if (url === REFRESH_URL) return jsonResponse(200, { success: true, data: { user: { id: "1" } } });
      meCalls++;
      return meCalls === 1 ? unauthenticated() : jsonResponse(200, { success: true, data: { orders: [] } });
    });

    const data = await apiFetch("/orders/mine");

    assert.deepEqual(data, { orders: [] });
    assert.deepEqual(
      calls.map((c) => c.url),
      [`${API_ORIGIN}/api/v1/orders/mine`, REFRESH_URL, `${API_ORIGIN}/api/v1/orders/mine`]
    );
    const refresh = calls[1];
    assert.equal(refresh.init.method, "POST");
    assert.equal(refresh.init.credentials, "include");
  });

  test("a retried write sends the same body again", async () => {
    let orderCalls = 0;
    stubFetch(({ url }) => {
      if (url === REFRESH_URL) return jsonResponse(200, { success: true, data: { user: {} } });
      orderCalls++;
      return orderCalls === 1 ? unauthenticated() : jsonResponse(201, { success: true, data: { order: {} } });
    });

    await apiFetch("/orders", { method: "POST", body: { items: [] }, headers: { "Idempotency-Key": "k1" } });

    const [first, , retry] = calls;
    assert.equal(retry.init.body, first.init.body);
    assert.equal(headersOf(retry).get("Idempotency-Key"), "k1");
  });

  test("parallel 401s share one refresh", async () => {
    const seen = new Map<string, number>();
    stubFetch(({ url }) => {
      if (url === REFRESH_URL) return jsonResponse(200, { success: true, data: { user: {} } });
      const n = (seen.get(url) ?? 0) + 1;
      seen.set(url, n);
      return n === 1 ? unauthenticated() : jsonResponse(200, { success: true, data: url });
    });

    await Promise.all([apiFetch("/orders/mine"), apiFetch("/auth/me"), apiFetch("/admin/stats")]);

    assert.equal(calls.filter((c) => c.url === REFRESH_URL).length, 1);
  });

  test("a failed refresh rethrows the original 401 and reports the ended session", async () => {
    const ended: number[] = [];
    const stop = onSessionExpired(() => ended.push(1));
    stubFetch(({ url }) =>
      url === REFRESH_URL
        ? jsonResponse(401, { success: false, error: { code: "UNAUTHENTICATED", message: "Session expired" } })
        : unauthenticated()
    );

    try {
      await assert.rejects(apiFetch("/orders/mine"), (err: unknown) => {
        assert.ok(err instanceof ApiError);
        assert.equal(err.status, 401);
        assert.equal(err.message, "Please log in");
        return true;
      });
      assert.equal(calls.length, 2); // the request and one refresh, no retry
      assert.equal(ended.length, 1);
    } finally {
      stop();
    }
  });

  test("a refresh that fails for another reason (429, 5xx, network) keeps the session and reports that error", async () => {
    const ended: number[] = [];
    const stop = onSessionExpired(() => ended.push(1));
    const refreshFailures: Array<[string, () => Response]> = [
      ["429", () => jsonResponse(429, { success: false, error: { code: "RATE_LIMITED", message: "Too many requests" } })],
      ["503", () => jsonResponse(503, { success: false, error: { code: "DATABASE_UNAVAILABLE", message: "Down" } })],
      [
        "network",
        () => {
          throw new TypeError("fetch failed");
        },
      ],
    ];
    const expectedCodes: Record<string, string> = {
      "429": "RATE_LIMITED",
      "503": "DATABASE_UNAVAILABLE",
      network: "NETWORK_ERROR",
    };

    try {
      for (const [name, refreshFailure] of refreshFailures) {
        stubFetch(({ url }) => (url === REFRESH_URL ? refreshFailure() : unauthenticated()));
        await assert.rejects(apiFetch("/orders/mine"), (err: unknown) => {
          assert.ok(err instanceof ApiError, name);
          assert.equal(err.code, expectedCodes[name], name);
          return true;
        });
      }
      assert.equal(ended.length, 0, "a failed refresh that isn't a 401 or 403 doesn't end the session");
    } finally {
      stop();
    }
  });

  test("a refresh answered with 403 also ends the session", async () => {
    const ended: number[] = [];
    const stop = onSessionExpired(() => ended.push(1));
    stubFetch(({ url }) =>
      url === REFRESH_URL
        ? jsonResponse(403, { success: false, error: { code: "FORBIDDEN", message: "No" } })
        : unauthenticated()
    );
    try {
      await assert.rejects(apiFetch("/orders/mine"), { status: 401 });
      assert.equal(ended.length, 1);
    } finally {
      stop();
    }
  });

  test("refresh: false makes a 401 final, without a refresh request", async () => {
    stubFetch(() => unauthenticated());
    await assert.rejects(apiFetch("/auth/me", { refresh: false }), { status: 401 });
    assert.equal(calls.length, 1);
  });

  test("a second 401 after a successful refresh is not retried again", async () => {
    stubFetch(({ url }) =>
      url === REFRESH_URL ? jsonResponse(200, { success: true, data: { user: {} } }) : unauthenticated()
    );

    await assert.rejects(apiFetch("/orders/mine"), { status: 401 });
    assert.equal(calls.length, 3);
  });

  test("auth endpoints never trigger a refresh, so a wrong password is just a 401", async () => {
    stubFetch(() => unauthenticated());

    for (const path of [
      "/auth/login",
      "/auth/register",
      "/auth/refresh",
      "/auth/logout",
      "/auth/google",
      "/auth/2fa/validate",
      "/auth/forgot-password",
      "/auth/reset-password",
    ]) {
      calls = [];
      await assert.rejects(apiFetch(path, { method: "POST", body: {} }), { status: 401 });
      assert.equal(calls.length, 1, path);
    }
  });

  test("other errors, such as 403, don't trigger a refresh", async () => {
    stubFetch(() => jsonResponse(403, { success: false, error: { code: "FORBIDDEN", message: "Admins only" } }));

    await assert.rejects(apiFetch("/admin/stats"), { status: 403 });
    assert.equal(calls.length, 1);
  });
});

describe("server-side cookie forwarding", () => {
  test("forwards only the access_token cookie", () => {
    const header = forwardedCookieHeader([
      { name: "theme", value: "dark" },
      { name: "access_token", value: "eyJhbGciOi.eyJzdWIi.sig-_" },
      { name: "refresh_token", value: "secret-refresh" },
      { name: "_ga", value: "tracking" },
    ]);
    assert.equal(header, "access_token=eyJhbGciOi.eyJzdWIi.sig-_");
  });

  test("forwards nothing when there's no access_token, or its value isn't a plain token", () => {
    assert.equal(forwardedCookieHeader([]), undefined);
    assert.equal(forwardedCookieHeader([{ name: "theme", value: "dark" }]), undefined);
    for (const value of ["", "a;b=c", "a\r\nX-Injected: 1", "a b", "a,b"]) {
      assert.equal(forwardedCookieHeader([{ name: "access_token", value }]), undefined, JSON.stringify(value));
    }
  });

  test("a server GET sends the forwarded cookie to the API origin only, never cached", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: { user: { id: "1" } } }));

    const data = await apiGetWithCookies("/auth/me", [
      { name: "access_token", value: "tok.en.value" },
      { name: "refresh_token", value: "secret-refresh" },
    ]);

    assert.deepEqual(data, { user: { id: "1" } });
    assert.equal(calls[0].url, `${API_ORIGIN}/api/v1/auth/me`);
    assert.equal(calls[0].init.method, "GET");
    assert.equal(calls[0].init.cache, "no-store");
    assert.equal(calls[0].init.credentials, "omit");
    // A redirect could otherwise carry the forwarded cookie to wherever it points.
    assert.equal(calls[0].init.redirect, "error");
    assert.equal(headersOf(calls[0]).get("Cookie"), "access_token=tok.en.value");
  });

  test("a server GET without an access_token sends no Cookie header", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: [] }));

    await apiGetWithCookies("/products", [{ name: "theme", value: "dark" }]);
    assert.equal(headersOf(calls[0]).get("Cookie"), null);
  });

  test("never sends cookies to an unrelated origin", async () => {
    stubFetch(() => jsonResponse(200, { success: true, data: null }));
    const cookies = [{ name: "access_token", value: "tok.en.value" }];

    for (const path of ["https://evil.example/steal", "//evil.example/steal", "/../../steal"]) {
      await assert.rejects(apiGetWithCookies(path, cookies), /API path/, path);
    }
    assert.equal(calls.length, 0);
  });

  test("server errors keep the backend code, like browser errors", async () => {
    stubFetch(() =>
      jsonResponse(401, { success: false, error: { code: "UNAUTHENTICATED", message: "Please log in" } })
    );

    await assert.rejects(apiGetWithCookies("/auth/me", []), (err: unknown) => {
      assert.ok(err instanceof ApiError);
      assert.equal(err.status, 401);
      assert.equal(err.code, "UNAUTHENTICATED");
      return true;
    });
  });
});
