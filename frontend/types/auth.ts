// Auth shapes from backend/API.md → Auth (backend/src/modules/users/user.service.ts: toPublicUser).

export type UserRole = "customer" | "admin";

export type User = {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  twoFactorEnabled: boolean;
};

export type LoginCredentials = {
  email: string;
  password: string;
};

export type RegisterInput = {
  username: string; // 1–100 characters
  email: string;
  password: string; // 8–72 bytes; common passwords are rejected
};

// POST /auth/login answers one of these. The second sets a 10-minute pending cookie for /auth/2fa/validate.
export type LoginResult = { user: User } | { requires2FA: true };
