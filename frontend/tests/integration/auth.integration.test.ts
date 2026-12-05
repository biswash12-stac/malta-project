// Real-backend checks for Phase 2 (auth). Skipped unless API_INTEGRATION_URL is set, so `npm test`
// and CI don't need a backend. Run only against an isolated local backend: an in-memory MongoDB
// replica set (checkout uses transactions), the real .env never loaded, email logged (SMTP_HOST
// empty), no Cloudinary or Google; never against Atlas.
//   API_INTEGRATION_URL=http://127.0.0.1:4100 INTEGRATION_MAIL_LOG=<backend log> \
//   INTEGRATION_ADMIN_EMAIL=... INTEGRATION_ADMIN_PASSWORD=... \
//   node --test "tests/integration/auth.integration.test.ts"
// Give each test file its own fresh backend. Run together against one backend, the store and admin
// files place more than 10 orders from one IP within 15 minutes, and the backend's order limit (which
// must not be loosened for tests) fails one of them. A bare directory (`node --test tests/integration/`)
// doesn't work on Node 22: name the file, or quote a glob such as "tests/integration/*.test.ts".
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { before, describe, test } from "node:test";

import { ApiError, apiErrorMessage, apiFetch } from "../../lib/api/client.ts";
import * as auth from "../../services/auth.services.ts";
import { createBrowserFetch } from "../helpers/browser-fetch.ts";

const API = process.env.API_INTEGRATION_URL;
const MAIL_LOG = process.env.INTEGRATION_MAIL_LOG;
const skip = !API ? "API_INTEGRATION_URL not set" : false;

const run = Date.now().toString(36);
const PASSWORD = "Integration-pass-91"; // gitleaks:allow — synthetic test password for @example.test accounts on an isolated in-memory backend; not a real secret.

let jar: ReturnType<typeof createBrowserFetch>["jar"];

// A fresh "browser" per test: new cookie jar, same API.
const newBrowser = () => {
  const browser = createBrowserFetch(process.env.INTEGRATION_PAGE_ORIGIN ?? "http://localhost:3000");
  globalThis.fetch = browser.browserFetch as typeof fetch;
  jar = browser.jar;
};

// The backend logs emails instead of sending them when SMTP isn't configured.
const latestMail = async (to: string, subject: string): Promise<string> => {
  assert.ok(MAIL_LOG, "INTEGRATION_MAIL_LOG is needed for email steps");
  for (let attempt = 0; attempt < 30; attempt++) {
    const lines = readFileSync(MAIL_LOG, "utf8").split("\n").reverse();
    for (const line of lines) {
      if (!line.includes(subject)) continue;
      const entry = JSON.parse(line) as { to?: string; subject?: string; text?: string };
      if (entry.to === to && entry.subject === subject && entry.text) return entry.text;
    }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`No "${subject}" email for ${to}`);
};

const codeFrom = (text: string) => /code is (\d{6})/.exec(text)?.[1] ?? assert.fail("no code in email");

before(() => {
  if (API) process.env.NEXT_PUBLIC_API_URL = API;
});

describe("auth against the real backend", { skip }, () => {
  test("register, current user, logout", async () => {
    newBrowser();
    const email = `reg-${run}@example.test`;

    const created = await auth.registerUser({ username: "Integration Customer", email, password: PASSWORD });
    assert.equal(created.email, email);
    assert.equal(created.role, "customer");
    assert.equal(created.twoFactorEnabled, false);
    assert.deepEqual(Object.keys(created).sort(), ["email", "id", "role", "twoFactorEnabled", "username"]);
    assert.ok(jar.has("access_token") && jar.has("refresh_token"), "session cookies set");

    assert.equal((await auth.fetchCurrentUser()).id, created.id);

    await auth.logoutUser();
    assert.ok(!jar.has("access_token") && !jar.has("refresh_token"), "logout clears both cookies");
    await assert.rejects(auth.fetchCurrentUser(), { status: 401 });
  });

  test("a wrong password is a plain 401 with the backend's message", async () => {
    newBrowser();
    const err = await auth.loginUser({ email: `nobody-${run}@example.test`, password: PASSWORD }).catch((e) => e);
    assert.ok(err instanceof ApiError);
    assert.equal(err.code, "UNAUTHENTICATED");
    assert.equal(apiErrorMessage(err), "Invalid email or password");
  });

  test("a weak password shows the backend's field message", async () => {
    newBrowser();
    const err = await auth
      .registerUser({ username: "x", email: `common-${run}@example.test`, password: "password" })
      .catch((e) => e);
    // The backend names every rule it breaks; the first is shown (backend auth.schema.ts → newPassword).
    assert.equal(apiErrorMessage(err), "Password: Password must contain an uppercase letter (A–Z)");
    assert.ok((err.details as { password: string[] }).password.includes("This password is too common"));
  });

  test("an expired access cookie is refreshed transparently, with a rotated refresh cookie", async () => {
    newBrowser();
    const email = `refresh-${run}@example.test`;
    await auth.registerUser({ username: "Refresh Customer", email, password: PASSWORD });
    const oldRefresh = jar.get("refresh_token")?.value;

    jar.delete("access_token"); // what the browser does after 15 minutes
    const me = await auth.fetchCurrentUser();

    assert.equal(me.email, email);
    assert.ok(jar.has("access_token"), "new access cookie");
    assert.notEqual(jar.get("refresh_token")?.value, oldRefresh, "refresh cookie rotated");
  });

  test("admin routes: an admin gets stats, a customer gets 403", async () => {
    const adminEmail = process.env.INTEGRATION_ADMIN_EMAIL;
    const adminPassword = process.env.INTEGRATION_ADMIN_PASSWORD;
    assert.ok(adminEmail && adminPassword, "INTEGRATION_ADMIN_EMAIL and _PASSWORD are needed");

    newBrowser();
    const result = await auth.loginUser({ email: adminEmail, password: adminPassword });
    assert.ok("user" in result && result.user.role === "admin");
    const stats = await apiFetch<Record<string, number>>("/admin/stats");
    assert.deepEqual(Object.keys(stats).sort(), ["ordersToday", "pendingOrders", "totalRevenue"]);

    newBrowser();
    await auth.registerUser({ username: "Not Admin", email: `notadmin-${run}@example.test`, password: PASSWORD });
    await assert.rejects(apiFetch("/admin/stats"), { status: 403, code: "FORBIDDEN" });
  });

  test("2FA: turn on with an emailed code, then log in with a second code", { timeout: 120_000 }, async () => {
    newBrowser();
    const email = `twofa-${run}@example.test`;
    await auth.registerUser({ username: "Two Factor", email, password: PASSWORD });

    await auth.requestTwoFactorEnable();
    const enableCode = codeFrom(await latestMail(email, "Your verification code"));
    assert.deepEqual(await auth.confirmTwoFactorEnable(enableCode), { twoFactorEnabled: true });
    assert.equal((await auth.fetchCurrentUser()).twoFactorEnabled, true);
    await auth.logoutUser();

    // The backend sends no new code within 60 seconds of the last one (RESEND_MS in
    // backend/src/modules/auth/two-factor.service.ts), and says nothing about it. Wait it out.
    await new Promise((r) => setTimeout(r, 61_000));

    newBrowser();
    const first = await auth.loginUser({ email, password: PASSWORD });
    assert.deepEqual(first, { requires2FA: true });
    assert.ok(!jar.has("access_token"), "no session before the code");

    // The second code must differ from the first: wait for a new email.
    let loginCode = enableCode;
    for (let i = 0; i < 30 && loginCode === enableCode; i++) {
      loginCode = codeFrom(await latestMail(email, "Your verification code"));
      if (loginCode === enableCode) await new Promise((r) => setTimeout(r, 100));
    }
    const signedIn = await auth.validateTwoFactorCode(loginCode);
    assert.equal(signedIn.email, email);
    assert.equal(signedIn.twoFactorEnabled, true);
    assert.ok(jar.has("access_token"));
  });

  test("password reset: emailed link, new password works, old sessions end", async () => {
    newBrowser();
    const email = `reset-${run}@example.test`;
    await auth.registerUser({ username: "Reset Customer", email, password: PASSWORD });
    const oldSession = new Map(jar);

    newBrowser();
    assert.equal(await auth.requestPasswordReset(email), null);
    const link = (await latestMail(email, "Reset your password")).match(/(\S+\/reset-password\?token=[0-9a-f]{64})/)?.[1];
    assert.ok(link, "reset link in the email");
    const url = new URL(link);
    assert.equal(url.pathname, "/reset-password", "the frontend has this page");
    const token = url.searchParams.get("token") ?? "";

    const newPassword = "Integration-new-pass-42";
    assert.equal(await auth.resetPassword(token, newPassword), null);
    await assert.rejects(auth.resetPassword(token, newPassword), ApiError, "a link works once");

    const result = await auth.loginUser({ email, password: newPassword });
    assert.ok("user" in result && result.user.email === email);

    // The session from before the reset no longer works, even after a refresh attempt.
    newBrowser();
    for (const [name, cookie] of oldSession) jar.set(name, cookie);
    await assert.rejects(auth.fetchCurrentUser(), { status: 401 });
  });
});
