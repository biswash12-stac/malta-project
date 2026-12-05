import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { objectIdParamSchema } from "../../utils/common.schema.js";
import {
  analyticsHandler,
  archiveHandler,
  getAdminHandler,
  listAdminHandler,
  restoreHandler,
  statsHandler,
  updateDeliveryDateHandler,
  updatePaymentHandler,
  updateStatusHandler,
} from "./order.controller.js";
import {
  adminOrderQuerySchema,
  analyticsQuerySchema,
  adminStatsQuerySchema,
  updateDeliveryDateSchema,
  updatePaymentSchema,
  updateStatusSchema,
} from "./order.schema.js";

export const adminOrderRoutes = Router();

adminOrderRoutes.use(requireAuth, requireRole("admin"));

adminOrderRoutes.get("/", validateRequest({ query: adminOrderQuerySchema }), listAdminHandler);
adminOrderRoutes.get("/:id", validateRequest({ params: objectIdParamSchema }), getAdminHandler);
adminOrderRoutes.patch(
  "/:id/status",
  validateRequest({ params: objectIdParamSchema, body: updateStatusSchema }),
  updateStatusHandler
);
adminOrderRoutes.patch(
  "/:id/delivery-date",
  validateRequest({ params: objectIdParamSchema, body: updateDeliveryDateSchema }),
  updateDeliveryDateHandler
);
adminOrderRoutes.patch(
  "/:id/payment",
  validateRequest({ params: objectIdParamSchema, body: updatePaymentSchema }),
  updatePaymentHandler
);
// Archive (soft delete) and restore. Only cancelled, unpaid orders can be archived.
adminOrderRoutes.post(
  "/:id/archive",
  validateRequest({ params: objectIdParamSchema }),
  archiveHandler
);
adminOrderRoutes.post(
  "/:id/restore",
  validateRequest({ params: objectIdParamSchema }),
  restoreHandler
);

// Sales & Analytics (admin only): revenue on delivery, pending value, trends, best sellers, gross
// profit where purchase costs were recorded.
export const adminAnalyticsRoutes = Router();

adminAnalyticsRoutes.get(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: analyticsQuerySchema }),
  analyticsHandler
);

export const adminStatsRoutes = Router();

adminStatsRoutes.get(
  "/",
  requireAuth,
  requireRole("admin"),
  validateRequest({ query: adminStatsQuerySchema }),
  statsHandler
);
