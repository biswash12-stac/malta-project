"use client";

// The logged-in user, from the backend's cookie session (backend/API.md → Auth).
// Nothing about the session is stored in the browser: the backend's httpOnly cookies are the only
// source of truth, and this context only mirrors GET /auth/me.

import { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from "react";

import { ApiError, onSessionExpired } from "@/lib/api/client";
import {
  fetchCurrentUser,
  loginUser,
  logoutUser,
  registerUser,
  requestPasswordReset,
  resetPassword as resetPasswordRequest,
  updateProfile as updateProfileRequest,
  validateTwoFactorCode,
} from "@/services/auth.services";
import type { User } from "@/types/auth";

export type { User } from "@/types/auth";

// "two-factor" means a code was emailed (or is held back after too many wrong guesses):
// finish with verifyTwoFactor.
export type LoginOutcome = { status: "signed-in"; user: User } | { status: "two-factor" };

type AuthContextType = {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<LoginOutcome>;
  verifyTwoFactor: (code: string) => Promise<User>;
  register: (username: string, email: string, password: string) => Promise<User>;
  requestPasswordReset: (email: string) => Promise<void>;
  resetPassword: (token: string, password: string) => Promise<void>;
  // Changes the signed-in user's name (PATCH /auth/me); the only editable profile field (client
  // decision, 2026-11-22). Rejects with an ApiError on failure; the user then stays as it was.
  updateProfile: (username: string) => Promise<void>;
  // Reloads the user from GET /auth/me, e.g. after turning 2FA on or off.
  refreshUser: () => Promise<void>;
  // Rejects when the backend can't be reached; the user then stays logged in. Callers show an error.
  logout: () => Promise<void>;
  // True when the session ended through logout() (not an expiry). Page guards then send to plain
  // /login, without ?next=, so the next person to log in isn't sent to the previous user's page.
  endedByLogout: boolean;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

// A non-secret hint that this browser has logged in, so a page load may need a refresh to restore
// the session. Without it, GET /auth/me doesn't refresh after a 401: every visit by a logged-out
// visitor would otherwise spend one of the backend's 60 refreshes per IP per 15 minutes.
const SESSION_HINT_KEY = "malta-session-hint";

const setSessionHint = (present: boolean) => {
  try {
    if (present) localStorage.setItem(SESSION_HINT_KEY, "1");
    else localStorage.removeItem(SESSION_HINT_KEY);
  } catch {
    // Storage blocked: the only cost is an extra refresh request.
  }
};

const hasSessionHint = () => {
  try {
    return localStorage.getItem(SESSION_HINT_KEY) === "1";
  } catch {
    return true; // can't tell, so allow the refresh
  }
};

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUserState] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [endedByLogout, setEndedByLogout] = useState(false);

  const setUser = useCallback((next: User | null) => {
    setSessionHint(next !== null);
    if (next !== null) setEndedByLogout(false); // a new session: later expiries keep their ?next=
    setUserState(next);
  }, []);

  useEffect(() => {
    let active = true;
    fetchCurrentUser({ refresh: hasSessionHint() })
      .then((current) => {
        if (active) setUser(current);
      })
      .catch((err: unknown) => {
        if (!active) return;
        if (err instanceof ApiError && err.status === 401) {
          setSessionHint(false); // no session to restore
        } else {
          // API unreachable or failing: show logged out, but keep the hint for the next load.
          console.warn("Could not load the current user", err);
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    const stop = onSessionExpired(() => {
      setEndedByLogout(false);
      setUser(null);
    });
    return () => {
      active = false;
      stop();
    };
  }, [setUser]);

  const login = useCallback(
    async (email: string, password: string): Promise<LoginOutcome> => {
      const result = await loginUser({ email: email.trim(), password });
      if ("requires2FA" in result) return { status: "two-factor" };
      setUser(result.user);
      return { status: "signed-in", user: result.user };
    },
    [setUser]
  );

  const verifyTwoFactor = useCallback(
    async (code: string) => {
      const signedIn = await validateTwoFactorCode(code.trim());
      setUser(signedIn);
      return signedIn;
    },
    [setUser]
  );

  const register = useCallback(
    async (username: string, email: string, password: string) => {
      const created = await registerUser({ username: username.trim(), email: email.trim(), password });
      setUser(created); // the backend logs the new account in
      return created;
    },
    [setUser]
  );

  // Throws if the backend couldn't be reached: the httpOnly cookies are only cleared by the backend,
  // so showing "logged out" after a failed request would leave the session usable on this computer.
  const logout = useCallback(async () => {
    await logoutUser();
    // Set together with the user (one render), so a page guard sees both at once.
    setEndedByLogout(true);
    setUser(null);
  }, [setUser]);

  const value = useMemo<AuthContextType>(
    () => ({
      user,
      isLoading,
      login,
      verifyTwoFactor,
      register,
      requestPasswordReset: async (email) => {
        await requestPasswordReset(email.trim());
      },
      resetPassword: async (token, password) => {
        await resetPasswordRequest(token, password);
        setUser(null); // a reset ends every session
      },
      updateProfile: async (username) => {
        const { user: updated } = await updateProfileRequest(username);
        setUser(updated);
      },
      refreshUser: async () => {
        setUser(await fetchCurrentUser());
      },
      logout,
      endedByLogout,
    }),
    [user, isLoading, login, verifyTwoFactor, register, logout, setUser, endedByLogout]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
