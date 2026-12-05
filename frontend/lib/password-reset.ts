import { ApiError } from "./api/client.ts";

// True when the backend refused the reset link itself (expired, already used or unknown), not the
// new password. The form can't succeed with that link, so the page should offer a new one instead.
// The backend answers 400 VALIDATION_ERROR with details.token (backend/src/modules/auth/password-reset.service.ts).
export const isResetLinkRejected = (err: unknown): boolean =>
  err instanceof ApiError &&
  err.code === "VALIDATION_ERROR" &&
  typeof err.details === "object" &&
  err.details !== null &&
  "token" in err.details;
