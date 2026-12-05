import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { objectIdParamSchema } from "../../utils/common.schema.js";
import { getAdminUserHandler, listAdminUsersHandler } from "./user.admin.controller.js";
import { adminUserQuerySchema } from "./user.schema.js";

// Read-only customer view for the admin. Accounts can't be edited or disabled here (owner decision).
export const adminUserRoutes = Router();

adminUserRoutes.use(requireAuth, requireRole("admin"));

adminUserRoutes.get("/", validateRequest({ query: adminUserQuerySchema }), listAdminUsersHandler);
adminUserRoutes.get("/:id", validateRequest({ params: objectIdParamSchema }), getAdminUserHandler);
