import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../lib/api/client.ts";
import { isResetLinkRejected } from "../lib/password-reset.ts";

// The backend's answer to an expired, used or unknown link (backend/src/modules/auth/password-reset.service.ts).
const linkRejected = new ApiError(400, "VALIDATION_ERROR", "Invalid input", {
  token: ["Invalid or expired link"],
});

test("an expired, used or unknown reset link is recognised, so the page can offer a new one", () => {
  assert.equal(isResetLinkRejected(linkRejected), true);
});

test("a rejected new password is not a dead link: the user can fix it on the same form", () => {
  const weakPassword = new ApiError(400, "VALIDATION_ERROR", "Invalid input", {
    password: ["This password is too common"],
  });
  assert.equal(isResetLinkRejected(weakPassword), false);
});

test("network, rate-limit and unknown errors are not treated as a dead link", () => {
  assert.equal(isResetLinkRejected(new ApiError(0, "NETWORK_ERROR", "Network error")), false);
  assert.equal(isResetLinkRejected(new ApiError(429, "RATE_LIMITED", "Too many requests")), false);
  assert.equal(isResetLinkRejected(new ApiError(400, "VALIDATION_ERROR", "Invalid input")), false);
  assert.equal(isResetLinkRejected(new Error("boom")), false);
  assert.equal(isResetLinkRejected(undefined), false);
});
