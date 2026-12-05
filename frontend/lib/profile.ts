// The profile name rule, the same as the backend's (backend/src/modules/auth/auth.schema.ts):
// trimmed, 1 to 100 characters. Returns the message to show, or null when the name is fine.
export const PROFILE_NAME_MAX = 100;

export const profileNameError = (name: string): string | null => {
  const trimmed = name.trim();
  if (!trimmed) return "Please enter your name.";
  if (trimmed.length > PROFILE_NAME_MAX) return `Your name can be at most ${PROFILE_NAME_MAX} characters.`;
  return null;
};
