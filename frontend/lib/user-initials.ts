import type { User } from "@/types/auth";

// The letters in the navbar's account circle. The backend stores one `username` (no first and last
// name), so: first and last word's initials, one initial for a one-word name, the email's first
// letter without a name, "?" without either. Array.from splits by code point, so an emoji or a
// character outside the basic plane is never cut in half.
export function userInitials({ username, email }: Pick<User, "username" | "email">): string {
  const words = username.trim().split(/\s+/).filter(Boolean);
  const first = (text: string) => Array.from(text)[0] ?? "";

  const letters =
    words.length >= 2
      ? first(words[0]) + first(words[words.length - 1])
      : words.length === 1
        ? first(words[0])
        : first(email.trim());

  return letters ? letters.toLocaleUpperCase() : "?";
}
