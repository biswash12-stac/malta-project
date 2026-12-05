import { z } from "zod";
import { paginationQuerySchema } from "../../utils/common.schema.js";
import { USER_ROLES } from "./user.model.js";

// GET /admin/users. Strict (from the pagination schema), so unknown or operator-shaped params are a 400.
export const adminUserQuerySchema = paginationQuerySchema.extend({
  q: z.string().trim().min(1).max(100).optional(), // part of the name or email, matched as plain text
  role: z.enum(USER_ROLES).optional(),
});

export type AdminUserQuery = z.infer<typeof adminUserQuerySchema>;
