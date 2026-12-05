import type { Request, Response } from "express";
import { sendSuccess } from "../../utils/api-response.js";
import { AppError } from "../../utils/app-error.js";
import type { PaginationQuery } from "../../utils/common.schema.js";
import type { AdminProductQuery, PublicProductQuery } from "./product.schema.js";
import {
  archiveProduct,
  createProduct,
  deactivateProduct,
  deleteProductPermanently,
  getAdminProduct,
  getPublicProduct,
  getSitemapEntries,
  getStockHistory,
  listAdminProducts,
  listPublicProducts,
  restoreProduct,
  updateProduct,
} from "./product.service.js";

// requireAuth runs first on every admin route; this only narrows the type.
const adminIdOf = (req: Request): string => {
  if (!req.user) throw AppError.unauthorized();
  return req.user.id;
};

export const listPublicHandler = async (req: Request, res: Response) => {
  sendSuccess(res, await listPublicProducts(req.query as unknown as PublicProductQuery));
};

export const sitemapHandler = async (_req: Request, res: Response) => {
  sendSuccess(res, await getSitemapEntries());
};

export const getPublicHandler = async (req: Request<{ slug: string }>, res: Response) => {
  sendSuccess(res, { product: await getPublicProduct(req.params.slug) });
};

export const listAdminHandler = async (req: Request, res: Response) => {
  sendSuccess(res, await listAdminProducts(req.query as unknown as AdminProductQuery));
};

export const getAdminHandler = async (req: Request<{ id: string }>, res: Response) => {
  sendSuccess(res, { product: await getAdminProduct(req.params.id) });
};

export const createHandler = async (req: Request, res: Response) => {
  sendSuccess(res, { product: await createProduct(req.body) }, 201);
};

export const updateHandler = async (req: Request<{ id: string }>, res: Response) => {
  sendSuccess(res, { product: await updateProduct(req.params.id, req.body, adminIdOf(req)) });
};

export const archiveHandler = async (req: Request<{ id: string }>, res: Response) => {
  sendSuccess(res, { product: await archiveProduct(adminIdOf(req), req.params.id) });
};

export const restoreHandler = async (req: Request<{ id: string }>, res: Response) => {
  sendSuccess(res, { product: await restoreProduct(req.params.id) });
};

export const deletePermanentlyHandler = async (req: Request<{ id: string }>, res: Response) => {
  await deleteProductPermanently(adminIdOf(req), req.params.id, req.body.confirmName);
  sendSuccess(res, null);
};

export const deleteHandler = async (req: Request<{ id: string }>, res: Response) => {
  await deactivateProduct(req.params.id);
  sendSuccess(res, null);
};

export const stockHistoryHandler = async (req: Request<{ id: string }>, res: Response) => {
  sendSuccess(res, await getStockHistory(req.params.id, req.query as unknown as PaginationQuery));
};
