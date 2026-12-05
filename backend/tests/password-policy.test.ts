import assert from "node:assert/strict";
import { test } from "node:test";

import { registerSchema, resetPasswordSchema } from "../src/modules/auth/auth.schema.js";

// The new-password policy, shared by registration and password reset (auth.schema.ts → newPassword).
// Login has its own schema, so existing accounts keep signing in with the passwords they have.
const TOKEN = "a".repeat(64);
const schemas = {
  register: (password: string) =>
    registerSchema.safeParse({ username: "Test", email: "a@b.co", password }),
  reset: (password: string) => resetPasswordSchema.safeParse({ token: TOKEN, password }),
};
const messages = (result: ReturnType<typeof schemas.register>) =>
  result.success
    ? []
    : result.error.issues.filter((i) => i.path[0] === "password").map((i) => i.message);

const UPPER = "Password must contain an uppercase letter (A–Z)";
const NUMBER = "Password must contain a number (0–9)";
const SPECIAL = "Password must contain a special character, such as ! @ # $ %";
const SHORT = "Password must be at least 8 characters";

for (const [name, parse] of Object.entries(schemas)) {
  test(`${name}: a password meeting all four requirements is accepted`, () => {
    for (const ok of [
      "Sunny-Market-42",
      "Abcdef1!",
      "Kathmandu#2026",
      "Pässwörd9?",
      "Ünïcode7€X",
    ]) {
      assert.deepEqual(messages(parse(ok)), [], ok);
    }
  });

  test(`${name}: each missing requirement is named`, () => {
    assert.deepEqual(messages(parse("sunny-market-42")), [UPPER]);
    assert.deepEqual(messages(parse("Sunny-Market-xx")), [NUMBER]);
    assert.deepEqual(messages(parse("SunnyMarket42")), [SPECIAL]);
    assert.deepEqual(messages(parse("Ab1!xyz")), [SHORT], "7 characters");
    // Letters with accents are letters, not special characters; a space is not a special character.
    assert.deepEqual(messages(parse("Pässwörd9")), [SPECIAL]);
    assert.deepEqual(messages(parse("Sunny Market 42")), [SPECIAL]);
    // The requirement is A–Z: an accented capital such as "Ü" doesn't count as the uppercase letter.
    assert.deepEqual(messages(parse("Ünïcode7€")), [UPPER]);
  });

  test(`${name}: the 72-byte limit stays (bytes, not characters)`, () => {
    // "é" is 2 bytes in UTF-8: "A1!" (3) + 34 × "é" (68) = 71 bytes; one more "é" = 73.
    assert.deepEqual(messages(parse(`A1!${"é".repeat(34)}`)), []);
    assert.ok(messages(parse(`A1!${"é".repeat(35)}`)).includes("Password is too long"));
  });

  test(`${name}: common and single-character passwords are still refused`, () => {
    // These also miss requirements now; the common-password rule still reports them too.
    for (const common of ["password", "Password1", "PASSWORD123", "malta123"]) {
      assert.ok(messages(parse(common)).includes("This password is too common"), common);
    }
    assert.ok(messages(parse("aaaaaaaa")).includes("This password is too common"));
    assert.ok(messages(parse("!!!!!!!!")).includes("This password is too common"));
  });
}
