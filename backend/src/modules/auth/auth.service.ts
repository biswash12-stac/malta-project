import bcrypt from "bcryptjs";
import { AppError } from "../../utils/app-error.js";
import { UserModel, type UserDocument } from "../users/user.model.js";
import {
  createUser,
  findUserByEmailWithPassword,
  toPublicUser,
  type PublicUser,
} from "../users/user.service.js";
import type { LoginInput, RegisterInput } from "./auth.schema.js";
import { RefreshSessionModel } from "./refresh-session.model.js";
import { loginWithGoogle } from "./google.service.js";
import {
  createSession,
  findSessionOwner,
  revokeAllSessions,
  signPendingLoginToken,
  verifyToken,
  type SessionTokens,
} from "./session.service.js";
import { sendCode, validateLogin } from "./two-factor.service.js";

export const BCRYPT_COST = 12;

// Compared against when the email is unknown or has no password, so every login failure
// takes the same time and response timing can't reveal which emails have accounts.
const DUMMY_HASH = bcrypt.hashSync("no-such-user", BCRYPT_COST);

export type LoginResult =
  { requires2FA: true; pendingToken: string } | ({ user: PublicUser } & SessionTokens);

const startSession = async (user: UserDocument): Promise<LoginResult> => ({
  user: toPublicUser(user),
  ...(await createSession(user)),
});

// The one place a password or Google login turns into a session, so neither can skip 2FA.
const completeLogin = async (user: UserDocument): Promise<LoginResult> => {
  if (!user.twoFactorEnabled) return startSession(user);
  await sendCode(user);
  return { requires2FA: true, pendingToken: signPendingLoginToken(user) };
};

export const register = async ({ password, ...profile }: RegisterInput): Promise<LoginResult> => {
  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  try {
    return await startSession(await createUser({ ...profile, passwordHash }));
  } catch (err) {
    // Rely on the unique index, not a prior lookup: two parallel signups can't both pass.
    if ((err as { code?: number }).code === 11000) {
      throw AppError.conflict("Email is already registered");
    }
    throw err;
  }
};

export const login = async ({ email, password }: LoginInput): Promise<LoginResult> => {
  const user = await findUserByEmailWithPassword(email);
  const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
  if (!user?.passwordHash || !matches) throw AppError.unauthorized("Invalid email or password");
  return completeLogin(user);
};

export const googleLogin = async (credential: string): Promise<LoginResult> =>
  completeLogin(await loginWithGoogle(credential));

export const finishTwoFactorLogin = async (
  pendingToken: unknown,
  code: string
): Promise<LoginResult> => startSession(await validateLogin(pendingToken, code));

// Ends every session of the user behind these cookies. Bad or expired cookies have nothing to end.
export const logout = async (accessToken: unknown, refreshToken: unknown): Promise<void> => {
  if (typeof refreshToken === "string") {
    const owner = await findSessionOwner(refreshToken);
    if (owner) {
      await revokeAllSessions(owner.userId, owner.tokenVersion);
      return;
    }
  }
  if (typeof accessToken !== "string") return;
  try {
    const { userId, tokenVersion } = verifyToken(accessToken, "access");
    await revokeAllSessions(userId, tokenVersion);
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
  }
};

// A signed-in user's own password change. Errors are 400s on their field, never a 401: the frontend
// answers a 401 by refreshing and retrying, which must not happen over a mistyped password. The update
// is conditional on the password and token version read here, so a parallel change or reset can't be
// overwritten, and it ends every session (tokenVersion + 1). The caller then signs this device in again.
export const changePassword = async (
  userId: string,
  currentPassword: string,
  newPassword: string
): Promise<{ user: PublicUser } & SessionTokens> => {
  const user = await UserModel.findById(userId).select("+passwordHash");
  if (!user) throw AppError.unauthorized();
  if (!user.passwordHash) {
    throw AppError.badRequest("Invalid input", {
      currentPassword: ["This account signs in with Google and has no password to change"],
    });
  }
  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw AppError.badRequest("Invalid input", {
      currentPassword: ["Current password is incorrect"],
    });
  }
  if (newPassword === currentPassword) {
    throw AppError.badRequest("Invalid input", {
      newPassword: ["Choose a password different from your current one"],
    });
  }

  const passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  const updated = await UserModel.findOneAndUpdate(
    { _id: user._id, passwordHash: user.passwordHash, tokenVersion: user.tokenVersion },
    { $set: { passwordHash }, $inc: { tokenVersion: 1 } },
    { new: true }
  );
  if (!updated) {
    throw AppError.conflict("Your password was changed at the same time. Sign in again and retry.");
  }
  await RefreshSessionModel.deleteMany({ user: user._id });
  return startSession(updated) as Promise<{ user: PublicUser } & SessionTokens>;
};
