// POST /auth/change-password: a signed-in user changes their own password. The current password is
// required, the new one follows the registration policy, every other session ends, and this device
// stays signed in with new cookies. A wrong current password is a 400 (not a 401), so the frontend's
// refresh-and-retry on 401 never signs the user out over a typo.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { PASSWORD, startAuthApp } from "./auth-test-app.js";

let t: Awaited<ReturnType<typeof startAuthApp>>;

before(async () => {
  t = await startAuthApp();
});
after(async () => {
  await t.stop();
});

const NEW_PASSWORD = "Brand-New-Pass-72";

const signedIn = async (email: string) => {
  const client = new t.Client();
  assert.equal((await client.register(email)).status, 201);
  return client;
};
const change = (client: InstanceType<typeof t.Client>, body: unknown) =>
  client.post("/auth/change-password", body);

test("the password changes; other sessions end; this device stays signed in", async () => {
  const email = "change@example.test";
  const device = await signedIn(email);
  const otherDevice = new t.Client();
  assert.equal((await otherDevice.login(email)).status, 200);
  const before = await t.UserModel.findOne({ email }).lean();

  const res = await change(device, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
  assert.equal(res.status, 200, res.raw);
  assert.equal(res.body.data.user.email, email);
  assert.ok(!("passwordHash" in res.body.data.user));
  assert.ok(!res.raw.includes(NEW_PASSWORD) && !res.raw.includes(PASSWORD), "no password echoed");
  assert.ok(device.jar.has("access_token") && device.jar.has("refresh_token"), "new cookies");

  assert.equal((await device.get("/auth/me")).status, 200, "this device keeps working");
  assert.equal((await otherDevice.get("/auth/me")).status, 401, "the other device is signed out");
  assert.equal((await otherDevice.post("/auth/refresh")).status, 401, "and can't refresh");

  assert.equal(
    (await new t.Client().login(email, PASSWORD)).status,
    401,
    "the old password is gone"
  );
  assert.equal((await new t.Client().login(email, NEW_PASSWORD)).status, 200);
  const now = await t.UserModel.findOne({ email }).lean();
  assert.equal(now?.tokenVersion, (before?.tokenVersion ?? 0) + 1);
});

test("a wrong current password is a 400 on that field, and changes nothing", async () => {
  const email = "wrongcurrent@example.test";
  const device = await signedIn(email);
  const res = await change(device, {
    currentPassword: "Not-The-Password-1",
    newPassword: NEW_PASSWORD,
  });
  assert.equal(res.status, 400);
  assert.equal(res.body.error.code, "VALIDATION_ERROR");
  assert.deepEqual(res.body.error.details.currentPassword, ["Current password is incorrect"]);
  assert.equal((await device.get("/auth/me")).status, 200, "still signed in");
  assert.equal((await new t.Client().login(email, PASSWORD)).status, 200, "password unchanged");
});

test("the new password follows the registration policy and must differ from the current one", async () => {
  const device = await signedIn("policy@example.test");
  const weak = await change(device, { currentPassword: PASSWORD, newPassword: "password" });
  assert.equal(weak.status, 400);
  assert.ok(weak.body.error.details.newPassword.includes("This password is too common"));

  const same = await change(device, { currentPassword: PASSWORD, newPassword: PASSWORD });
  assert.equal(same.status, 400);
  assert.deepEqual(same.body.error.details.newPassword, [
    "Choose a password different from your current one",
  ]);
});

test("the body is strict and both fields are required", async () => {
  const device = await signedIn("strict@example.test");
  for (const body of [
    {},
    { currentPassword: PASSWORD },
    { newPassword: NEW_PASSWORD },
    { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, role: "admin" },
    { currentPassword: PASSWORD, newPassword: NEW_PASSWORD, email: "other@example.test" },
    { currentPassword: { $ne: "" }, newPassword: NEW_PASSWORD },
  ]) {
    const res = await change(device, body);
    assert.equal(res.status, 400, JSON.stringify(body));
    assert.equal(res.body.error.code, "VALIDATION_ERROR");
  }
  assert.equal((await new t.Client().login("strict@example.test", PASSWORD)).status, 200);
});

test("without a session the password can't be changed", async () => {
  const res = await change(new t.Client(), {
    currentPassword: PASSWORD,
    newPassword: NEW_PASSWORD,
  });
  assert.equal(res.status, 401);
});

test("an account without a password (Google sign-in) can't use it", async () => {
  const email = "google-only@example.test";
  const device = await signedIn(email);
  await t.UserModel.updateOne({ email }, { $unset: { passwordHash: "" } });
  const res = await change(device, { currentPassword: PASSWORD, newPassword: NEW_PASSWORD });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.details.currentPassword);
  assert.equal(
    (await t.UserModel.findOne({ email }).select("+passwordHash").lean())?.passwordHash,
    undefined
  );
});

test("two parallel changes from one session: exactly one succeeds", async () => {
  const email = "parallel@example.test";
  const device = await signedIn(email);
  const results = await Promise.all([
    change(device, { currentPassword: PASSWORD, newPassword: "Parallel-One-11" }),
    change(device, { currentPassword: PASSWORD, newPassword: "Parallel-Two-22" }),
  ]);
  const statuses = results.map((r) => r.status).sort();
  assert.equal(statuses.filter((s) => s === 200).length, 1, JSON.stringify(statuses));
  const winner =
    results.find((r) => r.status === 200) === results[0] ? "Parallel-One-11" : "Parallel-Two-22";
  assert.equal(
    (await new t.Client().login(email, winner)).status,
    200,
    "the winner's password is set"
  );
});
