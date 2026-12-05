// The new-password policy, shown and checked on the register and reset-password forms. It mirrors
// the backend's `newPassword` (backend/src/modules/auth/auth.schema.ts), which is the authority and
// also refuses common passwords. Login doesn't use it: older accounts keep their passwords.

export const PASSWORD_MIN = 8;
const PASSWORD_MAX_BYTES = 72; // bcrypt ignores the rest; the backend refuses longer passwords

// Anything that isn't a letter (accents included), a number or a space. Built with the constructor
// because this project's TypeScript target (ES2017) rejects \p{...} in a regex literal.
const SPECIAL_CHARACTER = new RegExp("[^\\p{L}\\p{M}\\p{N}\\s]", "u");
// The backend counts one repeated character ("aaaaaaaa") as a common password.
const ONE_REPEATED_CHARACTER = /^([\s\S])\1*$/u;

// "a, b and c"
const listOf = (items: string[]) =>
  items.length > 1 ? `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}` : items[0];

// One sentence naming everything the password is missing, or undefined when it is acceptable.
// Shown only for a password the user has entered (on leaving the field, or on submit).
export const passwordProblem = (password: string): string | undefined => {
  const missing = [
    !/[A-Z]/.test(password) && "an uppercase letter (A–Z)",
    !/[0-9]/.test(password) && "a number (0–9)",
    !SPECIAL_CHARACTER.test(password) && "a special character (!@#$%)",
  ].filter((item): item is string => Boolean(item));
  const tooShort = password.length < PASSWORD_MIN;

  if (tooShort && missing.length) return `Use at least ${PASSWORD_MIN} characters, including ${listOf(missing)}.`;
  if (tooShort) return `Use at least ${PASSWORD_MIN} characters.`;
  if (missing.length) return `Add ${listOf(missing)}.`;
  if (new TextEncoder().encode(password).length > PASSWORD_MAX_BYTES) return "This password is too long.";
  if (ONE_REPEATED_CHARACTER.test(password)) return "This password is too common.";
  return undefined;
};
