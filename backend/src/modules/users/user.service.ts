import type { QueryFilter } from "mongoose";
import { AppError } from "../../utils/app-error.js";
import { pageOf, skipFor } from "../../utils/pagination.js";
import { OrderModel } from "../orders/order.model.js";
import { UserModel, type UserDocument, type UserRole } from "./user.model.js";
import type { AdminUserQuery } from "./user.schema.js";

export type PublicUser = {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  twoFactorEnabled: boolean;
};

// The only shape of a user that may be sent to a client: secrets can't slip through.
export const toPublicUser = (user: UserDocument): PublicUser => ({
  id: user.id,
  username: user.username,
  email: user.email,
  role: user.role,
  twoFactorEnabled: user.twoFactorEnabled,
});

export const findUserById = (id: string) => UserModel.findById(id);

// Only the name: the id always comes from the session, never from the request.
export const updateUsername = (id: string, username: string) =>
  UserModel.findByIdAndUpdate(id, { $set: { username } }, { new: true, runValidators: true });

// Matches the version too, so an old token can't end sessions that started after it was cancelled.
export const bumpTokenVersion = (id: string, tokenVersion: number) =>
  UserModel.updateOne(
    // Accounts created before tokenVersion existed have no stored value, which reads as 0.
    { _id: id, tokenVersion: tokenVersion === 0 ? { $in: [0, null] } : tokenVersion },
    { $inc: { tokenVersion: 1 } }
  );

export const findUserByEmailWithPassword = (email: string) =>
  UserModel.findOne({ email }).select("+passwordHash");

export const createUser = (data: { username: string; email: string; passwordHash: string }) =>
  UserModel.create(data);

// ---- Admin customer view (read-only) ----

// The fields an admin sees: never the password hash, token version, reset token or 2FA state fields.
const ADMIN_USER_FIELDS = "username email role emailVerified twoFactorEnabled createdAt";
const NEWEST_FIRST = { createdAt: -1, _id: -1 } as const;
const RECENT_ORDERS = 5;

// The search text is escaped, so "." or "(a+)+" are letters to find, not a pattern to run.
const escapeRegex = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Newest first. With q, a case-insensitive part of the name or email; it reads every user the role
// filter allows (no index), which is fine at a shop's customer count.
export const listAdminUsers = async ({ q, role, ...pagination }: AdminUserQuery) => {
  const filter: QueryFilter<UserDocument> = {};
  if (role) filter.role = role;
  if (q) {
    const pattern = new RegExp(escapeRegex(q), "i");
    filter.$or = [{ username: pattern }, { email: pattern }];
  }
  const [items, total] = await Promise.all([
    UserModel.find(filter)
      .select(ADMIN_USER_FIELDS)
      .sort(NEWEST_FIRST)
      .skip(skipFor(pagination))
      .limit(pagination.limit)
      .lean(),
    UserModel.countDocuments(filter),
  ]);
  return pageOf(items, total, pagination);
};

// One user with their order count and latest orders (the { user, createdAt } order index).
export const getAdminUser = async (id: string) => {
  const user = await UserModel.findById(id).select(ADMIN_USER_FIELDS).lean();
  if (!user) throw AppError.notFound("User not found");
  const [count, recent] = await Promise.all([
    OrderModel.countDocuments({ user: id }),
    OrderModel.find({ user: id })
      .select("orderNumber total status createdAt")
      .sort(NEWEST_FIRST)
      .limit(RECENT_ORDERS)
      .lean(),
  ]);
  return { user, orders: { count, recent } };
};
