// Auth calls (backend/API.md → Auth). Sessions are httpOnly cookies: nothing here sees a token.
// Relative .ts import so the integration tests can load this file in plain Node.
import { apiFetch } from "../lib/api/client.ts";
import type { LoginCredentials, LoginResult, RegisterInput, User } from "@/types/auth";

export const loginUser = (credentials: LoginCredentials) =>
  apiFetch<LoginResult>("/auth/login", { method: "POST", body: credentials });

export const validateTwoFactorCode = async (code: string): Promise<User> =>
  (await apiFetch<{ user: User }>("/auth/2fa/validate", { method: "POST", body: { code } })).user;

export const registerUser = async (input: RegisterInput): Promise<User> =>
  (await apiFetch<{ user: User }>("/auth/register", { method: "POST", body: input })).user;

// refresh: false skips the refresh after a 401, for visitors with no session to restore.
export const fetchCurrentUser = async (options: { refresh?: boolean } = {}): Promise<User> =>
  (await apiFetch<{ user: User }>("/auth/me", options)).user;

// The signed-in user's own name; the only profile field that can be changed (backend/API.md).
export const updateProfile = (username: string) =>
  apiFetch<{ user: User }>("/auth/me", { method: "PATCH", body: { username: username.trim() } });

export const logoutUser = () => apiFetch<null>("/auth/logout", { method: "POST" });

// Always succeeds (200) whether or not the email has an account, so it reveals nothing.
export const requestPasswordReset = (email: string) =>
  apiFetch<null>("/auth/forgot-password", { method: "POST", body: { email } });

// Ends every session of that account.
export const resetPassword = (token: string, password: string) =>
  apiFetch<null>("/auth/reset-password", { method: "POST", body: { token, password } });

// Signed in: other devices are signed out, and this one gets new session cookies.
export const changePassword = async (currentPassword: string, newPassword: string): Promise<User> =>
  (
    await apiFetch<{ user: User }>("/auth/change-password", {
      method: "POST",
      body: { currentPassword, newPassword },
    })
  ).user;

// Turning 2FA on or off: request a code by email, then confirm with it. While codes are held back
// after too many wrong guesses, the request still answers null but sends nothing (backend/API.md).
export const requestTwoFactorEnable = () => apiFetch<null>("/auth/2fa/enable", { method: "POST" });

export const confirmTwoFactorEnable = (code: string) =>
  apiFetch<{ twoFactorEnabled: true }>("/auth/2fa/verify", { method: "POST", body: { code } });

export const requestTwoFactorDisable = () => apiFetch<null>("/auth/2fa/disable/request", { method: "POST" });

export const confirmTwoFactorDisable = (code: string) =>
  apiFetch<{ twoFactorEnabled: false }>("/auth/2fa/disable", { method: "POST", body: { code } });
