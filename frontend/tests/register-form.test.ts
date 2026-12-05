import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../lib/api/client.ts";
import {
  registerServerErrors,
  validateRegister,
  validateRegisterField,
  type RegisterValues,
} from "../lib/register-form.ts";

const valid: RegisterValues = {
  name: "Test Customer",
  email: "customer@example.test",
  password: "Sunny-Market-42", // gitleaks:allow — synthetic password-policy fixture for a pure validator unit test; no account, no network; not a real secret.
  confirmPassword: "Sunny-Market-42", // gitleaks:allow — synthetic password-policy fixture for a pure validator unit test; no account, no network; not a real secret.
};

test("a complete, valid form has no errors", () => {
  assert.deepEqual(validateRegister(valid), {});
});

test("each empty field gets its own message, in page order", () => {
  const errors = validateRegister({ name: " ", email: "", password: "", confirmPassword: "" });
  assert.deepEqual(Object.keys(errors), ["name", "email", "password", "confirmPassword"]);
  assert.equal(errors.name, "Enter your full name.");
  assert.equal(errors.confirmPassword, "Confirm your password.");
});

test("the rules match the backend's registerSchema", () => {
  const check = (field: keyof RegisterValues, value: string, extra: Partial<RegisterValues> = {}) =>
    validateRegisterField(field, { ...valid, ...extra, [field]: value });

  assert.equal(check("name", "x".repeat(100)), undefined, "100 characters is allowed");
  assert.match(check("name", "x".repeat(101)) ?? "", /at most 100/);
  assert.equal(check("name", "  Ana  "), undefined, "trimmed like the backend");

  assert.equal(check("email", " customer@example.test "), undefined, "spaces are trimmed before sending");
  for (const bad of ["customer", "customer@", "@example.test", "customer@example", "a b@example.test"]) {
    assert.ok(check("email", bad), bad);
  }

  // The password rules themselves are covered in password-policy.test.ts; here, that the form uses them.
  assert.match(check("password", "Short-1", { confirmPassword: "Short-1" }) ?? "", /at least 8/);
  assert.match(check("password", "12345678") ?? "", /uppercase/, "8 digits alone are not enough any more");
  assert.match(check("password", "Sunny-Market") ?? "", /number/);
  assert.equal(check("password", "Sunny-Market-42"), undefined); // gitleaks:allow — synthetic password-policy fixture for a pure validator unit test; no account, no network; not a real secret.

  assert.equal(check("confirmPassword", "Different-42"), "Passwords do not match.");
});

test("a taken email (409 CONFLICT) is shown on the email field", () => {
  const err = new ApiError(409, "CONFLICT", "Email is already registered");
  assert.deepEqual(registerServerErrors(err), {
    fields: { email: "An account with this email already exists." },
    form: "",
  });
});

test("backend validation details go to their fields; username is the full-name field", () => {
  const err = new ApiError(400, "VALIDATION_ERROR", "Invalid input", {
    password: ["This password is too common"],
    username: ["Too big: expected string to have <=100 characters"],
  });
  assert.deepEqual(registerServerErrors(err), {
    fields: {
      password: "This password is too common.",
      name: "Too big: expected string to have <=100 characters.",
    },
    form: "",
  });
});

test("errors that belong to no field become one form message", () => {
  const formOnly = registerServerErrors(new ApiError(400, "VALIDATION_ERROR", "Invalid input", { _form: ["Bad body"] }));
  assert.deepEqual(formOnly.fields, {});
  assert.ok(formOnly.form);

  for (const err of [
    new ApiError(429, "RATE_LIMITED", "Too many attempts, try again later"),
    new ApiError(0, "NETWORK_ERROR", "Network error"),
    new ApiError(500, "INTERNAL", "Internal server error"),
    new Error("boom"),
  ]) {
    const result = registerServerErrors(err);
    assert.deepEqual(result.fields, {}, String(err));
    assert.ok(result.form.length > 0, String(err));
  }
});
