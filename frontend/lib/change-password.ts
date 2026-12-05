// The signed-in password change (POST /auth/change-password). These checks only help the user: the
// backend checks the current password and the full policy, and is the authority.
import { ApiError, apiErrorMessage } from "./api/client.ts";
import { passwordProblem } from "./password-policy.ts";

export type ChangePasswordValues = { current: string; next: string; confirm: string };
export type ChangePasswordField = keyof ChangePasswordValues;
export type ChangePasswordErrors = Partial<Record<ChangePasswordField, string>>;

export const changePasswordErrors = ({ current, next, confirm }: ChangePasswordValues): ChangePasswordErrors => {
  const errors: ChangePasswordErrors = {};
  if (!current) errors.current = "Enter your current password.";
  if (!next) errors.next = "Enter a new password.";
  else if (current && next === current) errors.next = "Choose a password different from your current one.";
  else {
    const problem = passwordProblem(next);
    if (problem) errors.next = problem;
  }
  if (next && !errors.next && confirm !== next) errors.confirm = "The new passwords don't match.";
  return errors;
};

const FIELD_OF: Record<string, ChangePasswordField> = { currentPassword: "current", newPassword: "next" };

// Where a refused change's error belongs: the field the backend named, or one message for the form.
export const changePasswordServerErrors = (err: unknown): { fields: ChangePasswordErrors; form: string } => {
  if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && err.details && typeof err.details === "object") {
    const fields: ChangePasswordErrors = {};
    for (const [name, messages] of Object.entries(err.details as Record<string, unknown>)) {
      const field = FIELD_OF[name];
      if (field && Array.isArray(messages) && typeof messages[0] === "string") fields[field] = messages[0];
    }
    if (Object.keys(fields).length > 0) return { fields, form: "" };
  }
  return { fields: {}, form: apiErrorMessage(err, "Your password couldn't be changed. Please try again.") };
};
