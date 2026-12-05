import assert from "node:assert/strict";
import { test } from "node:test";

import { passwordProblem } from "../lib/password-policy.ts";

// The same cases as backend/tests/password-policy.test.ts, so the form and the API agree.

test("a password meeting all four requirements is accepted", () => {
  for (const ok of ["Sunny-Market-42", "Abcdef1!", "Kathmandu#2026", "Pässwörd9?", "Ünïcode7€X"]) {
    assert.equal(passwordProblem(ok), undefined, ok);
  }
});

test("a single missing requirement is named", () => {
  assert.equal(passwordProblem("Ab1!xyz"), "Use at least 8 characters.", "7 characters");
  assert.equal(passwordProblem("sunny-market-42"), "Add an uppercase letter (A–Z).");
  assert.equal(passwordProblem("Sunny-Market-xx"), "Add a number (0–9).");
  assert.equal(passwordProblem("SunnyMarket42"), "Add a special character (!@#$%).");
  // Accented letters are letters, and a space is not a special character.
  assert.equal(passwordProblem("Pässwörd9"), "Add a special character (!@#$%).");
  assert.equal(passwordProblem("Sunny Market 42"), "Add a special character (!@#$%).");
  // The requirement is A–Z: "Ü" doesn't count as the uppercase letter.
  assert.equal(passwordProblem("Ünïcode7€"), "Add an uppercase letter (A–Z).");
});

test("several missing requirements are named in one sentence", () => {
  assert.equal(passwordProblem("sunnymarket"), "Add an uppercase letter (A–Z), a number (0–9) and a special character (!@#$%).");
  assert.equal(passwordProblem("Sunnymarket"), "Add a number (0–9) and a special character (!@#$%).");
  assert.equal(passwordProblem("abc"), "Use at least 8 characters, including an uppercase letter (A–Z), a number (0–9) and a special character (!@#$%).");
  assert.equal(passwordProblem("Ab1"), "Use at least 8 characters, including a special character (!@#$%).");
});

test("the 72-byte limit stays (bytes, not characters)", () => {
  // "é" is 2 bytes in UTF-8: "A1!" (3) + 34 × "é" (68) = 71 bytes; one more "é" = 73.
  assert.equal(passwordProblem(`A1!${"é".repeat(34)}`), undefined);
  assert.equal(passwordProblem(`A1!${"é".repeat(35)}`), "This password is too long.");
});

test("common and single-character passwords are refused", () => {
  // Common passwords now miss a requirement first; the backend also refuses them as common.
  for (const common of ["password", "Password1", "PASSWORD123", "malta123"]) {
    assert.ok(passwordProblem(common), common);
  }
  assert.ok(passwordProblem("aaaaaaaa"));
  assert.ok(passwordProblem("!!!!!!!!"));
});
