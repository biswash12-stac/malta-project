import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startAuthApp } from "./auth-test-app.js";

let t: Awaited<ReturnType<typeof startAuthApp>>;

before(async () => {
  t = await startAuthApp();
});
after(async () => {
  await t.stop();
});

const signedIn = async (email: string) => {
  const client = new t.Client();
  assert.equal((await client.register(email)).status, 201);
  return client;
};
const patchMe = (client: InstanceType<typeof t.Client>, body: unknown) =>
  client.request("PATCH", "/auth/me", body);

test("a signed-in customer changes their own name, and the session keeps working", async () => {
  const client = await signedIn("rename@shop.test");
  const res = await patchMe(client, { username: "  Sita Sharma  " });
  assert.equal(res.status, 200);
  assert.equal(res.body.data.user.username, "Sita Sharma", "trimmed");
  assert.equal(res.body.data.user.email, "rename@shop.test");
  assert.equal(res.body.data.user.role, "customer");
  assert.ok(!("passwordHash" in res.body.data.user) && !("tokenVersion" in res.body.data.user));

  const me = await client.get("/auth/me");
  assert.equal(me.status, 200, "no logout: the token version is unchanged");
  assert.equal(me.body.data.user.username, "Sita Sharma");
});

test("an empty, blank or too-long name is refused with the standard validation error", async () => {
  const client = await signedIn("badname@shop.test");
  for (const username of ["", "   ", "x".repeat(101)]) {
    const res = await patchMe(client, { username });
    assert.equal(res.status, 400, JSON.stringify(username));
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
    assert.ok(res.body.error.details.username, "the error names the field");
  }
  assert.equal((await patchMe(client, {})).status, 400, "the name is required");
  assert.equal((await t.UserModel.findOne({ email: "badname@shop.test" }))?.username, "Test");
});

test("protected fields can't be changed, not even next to a valid name", async () => {
  const client = await signedIn("sneaky@shop.test");
  const before = await t.UserModel.findOne({ email: "sneaky@shop.test" }).lean();
  for (const extra of [
    { role: "admin" },
    { email: "other@shop.test" },
    { tokenVersion: 99 },
    { twoFactorEnabled: true },
    { emailVerified: true },
    { passwordHash: "x" },
    { password: "New-Password-123" },
  ]) {
    const res = await patchMe(client, { username: "Renamed", ...extra });
    assert.equal(res.status, 400, JSON.stringify(extra));
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  }
  const now = await t.UserModel.findOne({ email: "sneaky@shop.test" }).lean();
  assert.equal(now?.role, "customer");
  assert.equal(now?.username, before?.username, "nothing was saved from a refused request");
  assert.equal(now?.tokenVersion, before?.tokenVersion);
});

test("a customer can't rename someone else by sending their ID", async () => {
  const victim = await signedIn("victim@shop.test");
  const victimId = (await victim.get("/auth/me")).body.data.user.id;
  const attacker = await signedIn("attacker@shop.test");

  const withId = await patchMe(attacker, { username: "Hacked", id: victimId });
  assert.equal(withId.status, 400, "an ID in the body is refused");
  const withUnderscoreId = await patchMe(attacker, { username: "Hacked", _id: victimId });
  assert.equal(withUnderscoreId.status, 400);
  const byPath = await attacker.request("PATCH", `/auth/me/${victimId}`, { username: "Hacked" });
  assert.equal(byPath.status, 404, "there is no per-user route");

  assert.equal((await victim.get("/auth/me")).body.data.user.username, "Test");
});

test("without a session the profile can't be changed", async () => {
  const anonymous = new t.Client();
  const res = await patchMe(anonymous, { username: "Nobody" });
  assert.equal(res.status, 401);
});
