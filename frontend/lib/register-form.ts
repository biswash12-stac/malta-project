// Checks for the registration form, shown next to each field before submitting. They mirror the
// backend's rules (backend/src/modules/auth/auth.schema.ts → registerSchema), which stay the
// authority: the backend re-checks everything, including its list of common passwords.
import { ApiError, apiErrorMessage } from "./api/client.ts";
import { passwordProblem } from "./password-policy.ts";

export type RegisterField = "name" | "email" | "password" | "confirmPassword";
export type RegisterValues = Record<RegisterField, string>;
export type RegisterErrors = Partial<Record<RegisterField, string>>;

// Top to bottom, as on the page: the first field with an error gets the focus.
export const REGISTER_FIELDS: RegisterField[] = ["name", "email", "password", "confirmPassword"];

export const NAME_MAX = 100; // username: trim().min(1).max(100)
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const validateRegisterField = (field: RegisterField, values: RegisterValues): string | undefined => {
  switch (field) {
    case "name": {
      const name = values.name.trim();
      if (!name) return "Enter your full name.";
      if (name.length > NAME_MAX) return `Use at most ${NAME_MAX} characters.`;
      return undefined;
    }
    case "email": {
      const email = values.email.trim();
      if (!email) return "Enter your email address.";
      if (!EMAIL_PATTERN.test(email)) return "Enter a valid email address, like you@example.com.";
      return undefined;
    }
    case "password": {
      if (!values.password) return "Create a password.";
      return passwordProblem(values.password);
    }
    case "confirmPassword": {
      if (!values.confirmPassword) return "Confirm your password.";
      if (values.confirmPassword !== values.password) return "Passwords do not match.";
      return undefined;
    }
  }
};

export const validateRegister = (values: RegisterValues): RegisterErrors => {
  const errors: RegisterErrors = {};
  for (const field of REGISTER_FIELDS) {
    const message = validateRegisterField(field, values);
    if (message) errors[field] = message;
  }
  return errors;
};

// Where a failed registration's error belongs (backend/API.md, and auth.service.ts / error.middleware.ts):
// 409 CONFLICT is a taken email; 400 VALIDATION_ERROR names its fields in `details`
// (`username` is the form's full name). Anything else is one message for the whole form.
const DETAIL_FIELDS: Record<string, RegisterField> = { username: "name", email: "email", password: "password" };

export const registerServerErrors = (err: unknown): { fields: RegisterErrors; form: string } => {
  if (err instanceof ApiError && err.status === 409 && err.code === "CONFLICT") {
    return { fields: { email: "An account with this email already exists." }, form: "" };
  }
  if (err instanceof ApiError && err.code === "VALIDATION_ERROR" && err.details && typeof err.details === "object") {
    const fields: RegisterErrors = {};
    let unplaced = false;
    for (const [key, messages] of Object.entries(err.details as Record<string, unknown>)) {
      const field = DETAIL_FIELDS[key];
      const first = Array.isArray(messages) && typeof messages[0] === "string" ? messages[0] : "";
      if (field && first) fields[field] = first.endsWith(".") ? first : `${first}.`;
      else unplaced = true;
    }
    if (Object.keys(fields).length > 0) return { fields, form: unplaced ? apiErrorMessage(err) : "" };
  }
  return { fields: {}, form: apiErrorMessage(err) };
};
