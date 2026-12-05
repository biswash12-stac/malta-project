import assert from "node:assert/strict";
import { afterEach, beforeEach, test } from "node:test";

import { profileNameError } from "../lib/profile.ts";
import { updateProfile } from "../services/auth.services.ts";

test("the name must have text and at most 100 characters, the same rule as the backend", () => {
  assert.equal(profileNameError("Sita Sharma"), null);
  assert.equal(profileNameError("  Sita  "), null, "spaces around it are trimmed, as on the backend");
  assert.equal(profileNameError("x".repeat(100)), null);
  assert.match(profileNameError("") ?? "", /enter your name/i);
  assert.match(profileNameError("    ") ?? "", /enter your name/i);
  assert.match(profileNameError("x".repeat(101)) ?? "", /100 characters/);
});

const realFetch = globalThis.fetch;
const realApiUrl = process.env.NEXT_PUBLIC_API_URL;
let sent: { url: string; method?: string; body?: string; credentials?: RequestCredentials }[] = [];

beforeEach(() => {
  sent = [];
  process.env.NEXT_PUBLIC_API_URL = "http://localhost:4000";
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    sent.push({ url: String(input), method: init?.method, body: init?.body as string, credentials: init?.credentials });
    const user = { id: "u1", username: "Sita Sharma", email: "sita@shop.test", role: "customer", twoFactorEnabled: false };
    return new Response(JSON.stringify({ success: true, data: { user } }), {
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
});

afterEach(() => {
  globalThis.fetch = realFetch;
  if (realApiUrl === undefined) delete process.env.NEXT_PUBLIC_API_URL;
  else process.env.NEXT_PUBLIC_API_URL = realApiUrl;
});

test("saving the profile sends only the trimmed name to PATCH /auth/me, with the session cookie", async () => {
  const result = await updateProfile("  Sita Sharma  ");
  assert.equal(sent.length, 1);
  assert.equal(new URL(sent[0].url).pathname, "/api/v1/auth/me");
  assert.equal(sent[0].method, "PATCH");
  assert.equal(sent[0].credentials, "include");
  assert.deepEqual(JSON.parse(sent[0].body ?? "{}"), { username: "Sita Sharma" }, "no other field is ever sent");
  assert.equal(result.user.username, "Sita Sharma");
});
