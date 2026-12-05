import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../lib/api/client.ts";
import { changePasswordErrors, changePasswordServerErrors } from "../lib/change-password.ts";

const valid = { current: "Old-Pass-word-1", next: "New-Pass-word-2", confirm: "New-Pass-word-2" };

test("a complete, valid form has no errors", () => {
  assert.deepEqual(changePasswordErrors(valid), {});
});

test("each field gets its own message", () => {
  assert.deepEqual(changePasswordErrors({ current: "", next: "", confirm: "" }), {
    current: "Enter your current password.",
    next: "Enter a new password.",
  });
  assert.match(changePasswordErrors({ ...valid, next: "short", confirm: "short" }).next ?? "", /at least 8/);
  assert.equal(changePasswordErrors({ ...valid, confirm: "Other-Pass-3" }).confirm, "The new passwords don't match.");
  assert.equal(
    changePasswordErrors({ ...valid, next: valid.current, confirm: valid.current }).next,
    "Choose a password different from your current one."
  );
});

test("the backend's field errors land on their fields; anything else is one form message", () => {
  const wrong = new ApiError(400, "VALIDATION_ERROR", "Invalid input", {
    currentPassword: ["Current password is incorrect"],
  });
  assert.deepEqual(changePasswordServerErrors(wrong), {
    fields: { current: "Current password is incorrect" },
    form: "",
  });
  const weak = new ApiError(400, "VALIDATION_ERROR", "Invalid input", {
    newPassword: ["This password is too common"],
  });
  assert.deepEqual(changePasswordServerErrors(weak).fields, { next: "This password is too common" });

  const limited = new ApiError(429, "TOO_MANY_REQUESTS", "Too many attempts, try again later");
  const result = changePasswordServerErrors(limited);
  assert.deepEqual(result.fields, {});
  assert.equal(result.form, "Too many attempts, try again later");
});
