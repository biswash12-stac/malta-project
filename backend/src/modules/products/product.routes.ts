import { Router } from "express";
import { requireAuth } from "../../middlewares/auth.middleware.js";
import { requireRole } from "../../middlewares/role.middleware.js";
import { validateRequest } from "../../middlewares/validate.middleware.js";
import { objectIdParamSchema, paginationQuerySchema } from "../../utils/common.schema.js";
import {
  archiveHandler,
  createHandler,
  deleteHandler,
  deletePermanentlyHandler,
  getAdminHandler,
  getPublicHandler,
  listAdminHandler,
  listPublicHandler,
  restoreHandler,
  sitemapHandler,
  stockHistoryHandler,
  updateHandler,
} from "./product.controller.js";
import {
  adminProductQuerySchema,
  createProductSchema,
  deleteProductSchema,
  productSlugParamSchema,
  publicProductQuerySchema,
  sitemapQuerySchema,
  updateProductSchema,
} from "./product.schema.js";

const adminOnly = [requireAuth, requireRole("admin")];

export const productRoutes = Router();

productRoutes.get("/", validateRequest({ query: publicProductQuerySchema }), listPublicHandler);
// Before "/:slug", so "sitemap" is never read as a product slug.
productRoutes.get("/sitemap", validateRequest({ query: sitemapQuerySchema }), sitemapHandler);
productRoutes.get("/:slug", validateRequest({ params: productSlugParamSchema }), getPublicHandler);
productRoutes.post("/", adminOnly, validateRequest({ body: createProductSchema }), createHandler);
productRoutes.patch(
  "/:id",
  adminOnly,
  validateRequest({ params: objectIdParamSchema, body: updateProductSchema }),
  updateHandler
);
productRoutes.delete(
  "/:id",
  adminOnly,
  validateRequest({ params: objectIdParamSchema }),
  deleteHandler
);

// Separate from the public routes, because admins also need to see hidden products.
export const adminProductRoutes = Router();

adminProductRoutes.get(
  "/",
  adminOnly,
  validateRequest({ query: adminProductQuerySchema }),
  listAdminHandler
);
adminProductRoutes.get(
  "/:id",
  adminOnly,
  validateRequest({ params: objectIdParamSchema }),
  getAdminHandler
);
// Archive (soft delete) and restore. Refused while the product is in an open order.
adminProductRoutes.post(
  "/:id/archive",
  adminOnly,
  validateRequest({ params: objectIdParamSchema }),
  archiveHandler
);
adminProductRoutes.post(
  "/:id/restore",
  adminOnly,
  validateRequest({ params: objectIdParamSchema }),
  restoreHandler
);
// Permanent deletion: archived products with no orders and no stock history only (see the service).
adminProductRoutes.delete(
  "/:id",
  adminOnly,
  validateRequest({ params: objectIdParamSchema, body: deleteProductSchema }),
  deletePermanentlyHandler
);
// Who changed a product's stock, when, by how much and why, newest first.
adminProductRoutes.get(
  "/:id/stock-history",
  adminOnly,
  validateRequest({ params: objectIdParamSchema, query: paginationQuerySchema }),
  stockHistoryHandler
);
