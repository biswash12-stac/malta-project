import type { OrderStatus } from "./order";

// GET /admin/users and GET /admin/users/:id (admin only, read-only).
export type AdminUser = {
  _id: string;
  username: string;
  email: string;
  role: "customer" | "admin";
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  createdAt: string;
};

export type AdminUserDetail = {
  user: AdminUser;
  orders: {
    count: number;
    recent: { _id: string; orderNumber: string; total: number; status: OrderStatus; createdAt: string }[];
  };
};
