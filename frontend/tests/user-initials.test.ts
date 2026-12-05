import assert from "node:assert/strict";
import { test } from "node:test";

import { userInitials } from "../lib/user-initials.ts";

test("two or more words give the first and last initial, upper-cased", () => {
  assert.equal(userInitials({ username: "Sita Sharma", email: "sita@shop.test" }), "SS");
  assert.equal(userInitials({ username: "  ram  bahadur   thapa ", email: "ram@shop.test" }), "RT");
});

test("a one-word name gives one initial", () => {
  assert.equal(userInitials({ username: "aayush", email: "a@shop.test" }), "A");
});

test("a name in another script keeps its first character whole", () => {
  assert.equal(userInitials({ username: "सीता शर्मा", email: "sita@shop.test" }), "सश");
  assert.equal(userInitials({ username: "😀 Emoji", email: "e@shop.test" }), "😀E", "a character outside the basic plane is not split");
});

test("with no name, the first letter of the email", () => {
  assert.equal(userInitials({ username: "", email: "maya@shop.test" }), "M");
  assert.equal(userInitials({ username: "   ", email: "  maya@shop.test" }), "M");
});

test("with neither, a placeholder instead of an empty circle", () => {
  assert.equal(userInitials({ username: "", email: "" }), "?");
});
