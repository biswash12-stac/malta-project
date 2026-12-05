import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email());

// The most common passwords that pass the length rule. Attackers try these first.
const COMMON_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "87654321",
  "password",
  "password1",
  "password12",
  "password123",
  "passw0rd",
  "pass1234",
  "qwerty123",
  "qwertyuiop",
  "1q2w3e4r",
  "1qaz2wsx",
  "abcd1234",
  "abc12345",
  "admin123",
  "admin1234",
  "administrator",
  "iloveyou",
  "letmein1",
  "welcome1",
  "welcome123",
  "nepal123",
  "kathmandu",
  "malta123",
]);

// Also catches a single repeated character, such as "aaaaaaaa".
const isTooCommon = (password: string) =>
  COMMON_PASSWORDS.has(password.toLowerCase()) || /^(.)\1*$/su.test(password);

// A special character is anything that is not a letter (accents included), a number or a space.
const SPECIAL_CHARACTER = /[^\p{L}\p{M}\p{N}\s]/u;

// For new passwords only (registration and password reset). Login doesn't check this policy, so
// accounts created under the old rules keep their passwords. The frontend shows the same rules
// (frontend/lib/password-policy.ts); this schema is the authority. Zod reports every rule that fails.
const newPassword = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .refine((p) => /[A-Z]/.test(p), "Password must contain an uppercase letter (A–Z)")
  .refine((p) => /[0-9]/.test(p), "Password must contain a number (0–9)")
  .refine(
    (p) => SPECIAL_CHARACTER.test(p),
    "Password must contain a special character, such as ! @ # $ %"
  )
  // bcrypt ignores everything past 72 bytes, so a longer password would be silently cut.
  .refine((p) => Buffer.byteLength(p) <= 72, "Password is too long")
  .refine((p) => !isTooCommon(p), "This password is too common");

export const registerSchema = z.object({
  username: z.string().trim().min(1).max(100),
  email,
  password: newPassword,
});

// Customers may change only their name (client decision, 2026-11-22). Strict, so a role, email, ID or
// any other field in the body is a 400 instead of being ignored.
export const updateProfileSchema = z.strictObject({ username: registerSchema.shape.username });

// A signed-in user's own password change. Strict, so no other field can ride along. The current
// password is checked like a login (any length up to 200); the new one follows the full policy.
export const changePasswordSchema = z.strictObject({
  currentPassword: z.string().min(1).max(200),
  newPassword,
});

export const forgotPasswordSchema = z.object({ email });

export const resetPasswordSchema = z.object({
  token: z.string().regex(/^[0-9a-f]{64}$/, "Invalid or expired link"),
  password: newPassword,
});

export const twoFactorCodeSchema = z.object({
  code: z.string().regex(/^\d{6}$/, "Enter the 6-digit code"),
});

export const googleLoginSchema = z.object({
  credential: z.string().min(1).max(5000),
});

export const loginSchema = z.object({
  email,
  password: z.string().min(1).max(200),
});

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
