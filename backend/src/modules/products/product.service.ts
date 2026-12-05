import mongoose, {
  type ClientSession,
  type QueryFilter,
  type SortOrder,
  type Types,
} from "mongoose";
import { AppError } from "../../utils/app-error.js";
import type { PaginationQuery } from "../../utils/common.schema.js";
import { pageOf, skipFor } from "../../utils/pagination.js";
import { slugify } from "../../utils/slugify.js";
import { CategoryModel } from "../categories/category.model.js";
import { OrderModel } from "../orders/order.model.js";
import { ORDER_STATUSES, isFinalStatus } from "../orders/order.status.js";
import {
  assertImagesAllowed,
  claimUploadTickets,
  queueImageRemoval,
} from "../uploads/upload.service.js";
import { ProductModel, type Product } from "./product.model.js";
import { StockAdjustmentModel } from "./stock-adjustment.model.js";
import { logger } from "../../utils/logger.js";
import { env } from "../../config/env.js";
import { DEV_CATALOG } from "../../scripts/dev-catalog/catalog-data.js";
import { applyPriceRules } from "./product.pricing.js";
import {
  LOW_STOCK_MAX,
  SKU_PATTERN,
  type ADMIN_PRODUCT_SORTS,
  type AdminProductQuery,
  type CreateProductInput,
  type PublicProductQuery,
  type UpdateProductInput,
} from "./product.schema.js";

type AdminProductSort = (typeof ADMIN_PRODUCT_SORTS)[number];

const LIST_FIELDS =
  "nameEn nameNp slug price offerPrice priorLowestPrice unit stock category shopRating isFeatured";
const PUBLIC_LIST_FIELDS = `${LIST_FIELDS} images.url`;
const PUBLIC_DETAIL_FIELDS = `${PUBLIC_LIST_FIELDS} description`;
// The SKU is admin-only: it's never in the public fields above.
const ADMIN_FIELDS = `${LIST_FIELDS} images description isActive sku costPrice deletedAt createdAt updatedAt`;

// Search: whole words (the text index, with word forms) plus the start of any word in either name,
// so "re" finds "Red Bull" while it is being typed. Each kind is capped, so one search reads at most
// 2 × SEARCH_CAP ids; the prefix match can't use an index and scans the products the filter allows.
const SEARCH_CAP = 1000;
// Bigger than any description-only text score (weight 1), smaller than a whole-word name match
// (weight 10), so prefixes rank between them and whole words that also match as prefixes come first.
const PREFIX_SCORE = 5;
const MAX_SEARCH_TERMS = 10;

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
// The term at the start of the name or right after a space, hyphen, slash or bracket.
const wordStart = (term: string) => ({
  $regex: `(?:^|[\\s\\-/(])${escapeRegExp(term)}`,
  $options: "i",
});

// An admin search that is exactly a product's SKU puts that product first (the sku index finds it).
const EXACT_SKU_SCORE = 1000;

// The query for one SKU. sku_unique is a partial index (sku of type string), and MongoDB only uses a
// partial index when the query itself guarantees that condition: { sku } alone scans every product.
// Exported so tests/product-query-plans.test.ts explains this exact shape.
export const exactSkuFilter = (sku: string): QueryFilter<Product> => ({
  sku: { $eq: sku, $type: "string" },
});

const searchRanking = async (filter: QueryFilter<Product>, q: string, exactSku?: string) => {
  const terms = q.split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_TERMS);
  // Every typed word must start a word in the English or the Nepali name.
  const everyTermStartsAWord = {
    $and: terms.map((term) => ({
      $or: [{ nameEn: wordStart(term) }, { nameNp: wordStart(term) }],
    })),
  };
  const [textHits, prefixHits, skuHits] = await Promise.all([
    ProductModel.find({ ...filter, $text: { $search: q } }, { score: { $meta: "textScore" } })
      .select("_id")
      .sort({ score: { $meta: "textScore" } })
      .limit(SEARCH_CAP)
      .lean<{ _id: Types.ObjectId; score: number }[]>(),
    ProductModel.find({ ...filter, ...everyTermStartsAWord })
      .select("_id")
      .limit(SEARCH_CAP)
      .lean<{ _id: Types.ObjectId }[]>(),
    exactSku
      ? ProductModel.find({ ...filter, ...exactSkuFilter(exactSku) })
          .select("_id")
          .limit(1)
          .lean<{ _id: Types.ObjectId }[]>()
      : Promise.resolve([]),
  ]);

  const scores = new Map<string, number>();
  for (const { _id, score } of textHits) scores.set(String(_id), score);
  for (const { _id } of prefixHits) {
    scores.set(String(_id), (scores.get(String(_id)) ?? 0) + PREFIX_SCORE);
  }
  for (const { _id } of skuHits) {
    scores.set(String(_id), (scores.get(String(_id)) ?? 0) + EXACT_SKU_SCORE);
  }
  // Best first; equal scores newest first (an ObjectId's hex starts with its creation time).
  return [...scores]
    .sort(([a, x], [b, y]) => y - x || (b > a ? 1 : b < a ? -1 : 0))
    .map(([id]) => id);
};

const NEWEST: Record<string, SortOrder> = { createdAt: -1, _id: -1 };
// Names compare without regard to case or accents.
const NAME_COLLATION = { locale: "en", strength: 2 };

type ListOptions = {
  // Instead of newest first (or, with a search, instead of relevance). _id keeps ties stable.
  sort?: Record<string, SortOrder> | undefined;
  collation?: typeof NAME_COLLATION | undefined;
  exactSku?: string | undefined; // admin search only
};

const listProducts = async (
  filter: QueryFilter<Product>,
  fields: string,
  categoryFields: string,
  pagination: PaginationQuery & { q?: string | undefined },
  { sort, collation, exactSku }: ListOptions = {}
) => {
  if (pagination.q) {
    const ranked = await searchRanking(filter, pagination.q, exactSku);
    if (sort) {
      // The search decides which products match (at most 2 × SEARCH_CAP + 1 ids); the sort orders them.
      const query = ProductModel.find({ _id: { $in: ranked } })
        .select(fields)
        .sort(sort)
        .skip(skipFor(pagination))
        .limit(pagination.limit)
        .populate({ path: "category", select: categoryFields });
      if (collation) query.collation(collation);
      return pageOf(await query.lean(), ranked.length, pagination);
    }
    const start = skipFor(pagination);
    const pageIds = ranked.slice(start, start + pagination.limit);
    const docs = await ProductModel.find({ _id: { $in: pageIds } })
      .select(fields)
      .populate({ path: "category", select: categoryFields })
      .lean();
    const byId = new Map(docs.map((doc) => [String(doc._id), doc]));
    // A product removed between the two reads simply drops out of this page.
    const items = pageIds.flatMap((id) => byId.get(id) ?? []);
    return pageOf(items, ranked.length, pagination);
  }

  const query = ProductModel.find(filter)
    .select(fields)
    .sort(sort ?? NEWEST)
    .skip(skipFor(pagination))
    .limit(pagination.limit)
    .populate({ path: "category", select: categoryFields });
  if (collation) query.collation(collation);
  const [items, total] = await Promise.all([query.lean(), ProductModel.countDocuments(filter)]);
  return pageOf(items, total, pagination);
};

// Products keep their own isActive, so reactivating a category restores them as they were.
export const notInHiddenCategory = async (): Promise<QueryFilter<Product>> => {
  const hidden = await CategoryModel.find({ isActive: false }).select("_id").lean();
  return hidden.length > 0 ? { category: { $nin: hidden.map(({ _id }) => _id) } } : {};
};

export const listPublicProducts = async ({
  category,
  featured,
  onSale,
  ...rest
}: PublicProductQuery) => {
  const filter: QueryFilter<Product> = {
    isActive: true,
    ...(featured && { isFeatured: true }),
    // offerPrice is null when there is no offer (the default). The model refuses an offer that isn't
    // below the price, but only in save(), so the $expr guard keeps a record written another way out.
    ...(onSale && { offerPrice: { $ne: null }, $expr: { $lt: ["$offerPrice", "$price"] } }),
  };

  if (category) {
    const found = await CategoryModel.findOne({ slug: category, isActive: true })
      .select("_id")
      .lean();
    if (!found) return pageOf([], 0, rest);
    filter.category = found._id;
  } else {
    Object.assign(filter, await notInHiddenCategory());
  }
  return listProducts(filter, PUBLIC_LIST_FIELDS, "name slug", rest);
};

// Sitemap eligibility. Indexable = active, not archived, in a visible category, and real catalogue:
// - E2E test products (slug "e2e-...") are never listed.
// - Generated development products (the dev seed's own names) are left out outside production only:
//   the seed refuses to run in production, so production never holds them, and a client product may
//   legitimately share one of their slugs (for example sunflower-oil-1-l).
// Hidden status alone never marks a product as test data: shown again, it is listed again.
const E2E_SLUG = /^e2e-/;
const DEV_SEED_SLUGS = new Set(
  DEV_CATALOG.flatMap((category) => category.products.map((p) => slugify(p.nameEn)))
);

export const getSitemapEntries = async (isProduction = env.isProduction) => {
  const products = await ProductModel.find({
    isActive: true,
    deletedAt: null,
    ...(await notInHiddenCategory()),
  })
    .select("slug category updatedAt")
    .sort({ slug: 1 })
    .lean();
  const eligible = products.filter(
    (p) => !E2E_SLUG.test(p.slug) && (isProduction || !DEV_SEED_SLUGS.has(p.slug))
  );
  // Only categories that hold at least one listed product: an empty category page is not indexed.
  // Categories have no timestamps: a category changes when its newest listed product does.
  const newest = new Map<string, Date>();
  for (const p of eligible) {
    const key = String(p.category);
    if (!newest.has(key) || p.updatedAt > newest.get(key)!) newest.set(key, p.updatedAt);
  }
  const categories = await CategoryModel.find({
    isActive: true,
    _id: { $in: [...newest.keys()] },
  })
    .select("slug")
    .sort({ slug: 1 })
    .lean();
  return {
    products: eligible.map((p) => ({ slug: p.slug, updatedAt: p.updatedAt })),
    categories: categories.map((c) => ({ slug: c.slug, updatedAt: newest.get(String(c._id)) })),
  };
};

export const getPublicProduct = async (slug: string) => {
  const product = await ProductModel.findOne({
    slug,
    isActive: true,
    ...(await notInHiddenCategory()),
  })
    .select(PUBLIC_DETAIL_FIELDS)
    .populate({ path: "category", select: "name slug" })
    .lean();

  if (!product) throw AppError.notFound("Product not found");
  return product;
};

// Every sort ends in _id, so products with equal values keep one order across pages.
const ADMIN_SORTS: Record<AdminProductSort, Record<string, SortOrder>> = {
  newest: NEWEST,
  oldest: { createdAt: 1, _id: 1 },
  "name-asc": { nameEn: 1, _id: 1 },
  "name-desc": { nameEn: -1, _id: -1 },
  "price-asc": { price: 1, _id: 1 },
  "price-desc": { price: -1, _id: -1 },
  "stock-asc": { stock: 1, _id: 1 },
  "stock-desc": { stock: -1, _id: -1 },
};

export const listAdminProducts = ({
  category,
  isActive,
  stockStatus,
  sort,
  archived,
  ...rest
}: AdminProductQuery) => {
  // A search that looks like a SKU also matches that exact SKU.
  const asSku = rest.q?.trim().toUpperCase();
  return listProducts(
    {
      ...(category && { category }),
      // Archived products have their own list; the normal one leaves them out.
      deletedAt: archived ? { $ne: null } : null,
      ...(isActive !== undefined && { isActive }),
      ...(stockStatus === "out" && { stock: 0 }),
      ...(stockStatus === "low" && { stock: { $gte: 1, $lte: LOW_STOCK_MAX } }),
    },
    ADMIN_FIELDS,
    "name slug isActive",
    rest,
    {
      // No sort: newest first, or relevance when searching (as before).
      sort: sort ? ADMIN_SORTS[sort] : undefined,
      collation: sort?.startsWith("name") ? NAME_COLLATION : undefined,
      exactSku: asSku && SKU_PATTERN.test(asSku) ? asSku : undefined,
    }
  );
};

export const getAdminProduct = async (id: string) => {
  const product = await ProductModel.findById(id)
    .select(ADMIN_FIELDS)
    .populate({ path: "category", select: "name slug isActive" })
    .lean();

  if (!product) throw AppError.notFound("Product not found");
  return product;
};

const categoryNotFound = () =>
  AppError.badRequest("Invalid input", { category: ["Category not found"] });

const assertCategoryExists = async (id: string) => {
  if (!(await CategoryModel.exists({ _id: id }))) throw categoryNotFound();
};

// A category can be deleted permanently between assertCategoryExists and the product's save. Saving a
// product never writes the category document, so no transaction would notice: the save is checked again
// after it lands, and undone if the category is gone. (The category deletion re-checks the other way.)
const categoryStillExists = async (id: string) =>
  (await CategoryModel.countDocuments({ _id: id })) > 0;

// Images no product uses yet, so each file is checked once and a rejected one can be deleted.
const assertNewImagesAllowed = async (images: { publicId: string }[] | undefined) => {
  const publicIds = (images ?? []).map((image) => image.publicId);
  if (publicIds.length === 0) return;
  // Claim first, so the cleanup job can't delete an image while this save checks and stores it.
  await claimUploadTickets(publicIds);
  const inUse = new Set<string>(
    await ProductModel.distinct("images.publicId", { "images.publicId": { $in: publicIds } })
  );
  await assertImagesAllowed(publicIds.filter((publicId) => !inUse.has(publicId)));
};

// Rely on the unique indexes, not a prior lookup: two parallel requests can't both pass. The error
// names the field, so the admin form can show it there: the SKU, or the English name (its slug).
const duplicateField = (err: unknown): never => {
  if ((err as { code?: number }).code === 11000) {
    const keys = Object.keys((err as { keyPattern?: object }).keyPattern ?? {});
    if (keys.includes("sku")) {
      throw new AppError(409, "CONFLICT", "A product with this SKU already exists", {
        sku: ["A product with this SKU already exists"],
      });
    }
    throw new AppError(409, "CONFLICT", "A product with this English name already exists", {
      nameEn: ["A product with this English name already exists"],
    });
  }
  throw err;
};

export const createProduct = async ({ sku, ...input }: CreateProductInput) => {
  await assertCategoryExists(input.category);
  await assertNewImagesAllowed(input.images);

  // A missing or null SKU leaves the field out entirely (no SKU is ever invented).
  const product = new ProductModel({ ...input, ...(sku && { sku }), slug: slugify(input.nameEn) });
  applyPriceRules(product, null);
  await product.save().catch(duplicateField);
  if (!(await categoryStillExists(input.category))) {
    await ProductModel.deleteOne({ _id: product._id });
    throw categoryNotFound();
  }
  return getAdminProduct(product.id);
};

// The stock change, made only if the stock is still what the admin's form was loaded with. One
// conditional write, so an order that changed the stock meanwhile can't be overwritten.
const setStockIfUnchanged = async (
  id: string,
  stock: number,
  expectedStock: number,
  session: ClientSession
) => {
  const { matchedCount } = await ProductModel.updateOne(
    { _id: id, stock: expectedStock },
    { $set: { stock } },
    { session }
  );
  if (matchedCount === 1) return;
  const current = await ProductModel.findById(id).select("stock").session(session).lean();
  if (!current) throw AppError.notFound("Product not found");
  throw new AppError(
    409,
    "STOCK_CHANGED",
    "The stock changed after this product was opened (for example, an order was placed). Check the current stock and save again.",
    { currentStock: current.stock }
  );
};

export const updateProduct = async (
  id: string,
  { stock, expectedStock, stockReason, sku, ...input }: UpdateProductInput,
  adminId: string
) => {
  if (input.category) await assertCategoryExists(input.category);

  const product = await ProductModel.findById(id).select("+priceHistory");
  if (!product) throw AppError.notFound("Product not found");
  if (product.deletedAt) throw archivedProduct();
  // After the 404 check, so editing a missing product never calls Cloudinary or deletes an upload.
  await assertNewImagesAllowed(input.images);

  const previousPrice = product.offerPrice ?? product.price;
  const previousCategory = product.category;
  if (input.images) {
    // Images this edit takes off the product are queued for deletion, never deleted here: another
    // product may be saving one right now. Queued before the save, so a crash can't lose the request;
    // if the save fails, the cleanup sees the image still in use and only drops the ticket.
    const kept = new Set(input.images.map((image) => image.publicId));
    const removed = product.images
      .map((image) => image.publicId)
      .filter((publicId) => !kept.has(publicId));
    await queueImageRemoval(removed, id);
  }
  // The slug isn't set here: product URLs stay the same when a product is renamed.
  product.set(input);
  // null clears the SKU: the field is removed, not stored as null.
  if (sku !== undefined) product.set("sku", sku ?? undefined);
  applyPriceRules(product, previousPrice);

  if (stock === undefined) {
    // save() runs the model's offer price check against the stored price
    await product.save().catch(duplicateField);
  } else {
    // The stock check and the other fields commit together: a refused stock change saves nothing.
    // transaction() retries on a write conflict with a concurrent order, and resets the document.
    await mongoose.connection
      .transaction(async (session) => {
        const before = expectedStock as number;
        await setStockIfUnchanged(id, stock, before, session);
        // The guard matched, so the stock was exactly `before`. Saving the same value isn't an
        // adjustment. The entry commits or rolls back with the stock write and the other fields.
        if (stock !== before) {
          await StockAdjustmentModel.create(
            [
              {
                product: id,
                before,
                after: stock,
                change: stock - before,
                reason: stockReason ?? null,
                by: adminId,
              },
            ],
            { session }
          );
        }
        // stock isn't set on the document, so save() writes only the other changed fields.
        await product.save({ session });
      })
      .catch(duplicateField);
  }
  if (input.category && !(await categoryStillExists(input.category))) {
    await ProductModel.updateOne(
      { _id: id, category: input.category },
      { $set: { category: previousCategory } }
    );
    throw categoryNotFound();
  }
  return getAdminProduct(id);
};

// The admin stock changes of one product, newest first. Hidden products keep their history.
export const getStockHistory = async (id: string, pagination: PaginationQuery) => {
  if (!(await ProductModel.exists({ _id: id }))) throw AppError.notFound("Product not found");
  const filter = { product: id };
  const [items, total] = await Promise.all([
    StockAdjustmentModel.find(filter)
      .select("before after change reason by createdAt")
      .sort({ createdAt: -1, _id: -1 })
      .skip(skipFor(pagination))
      .limit(pagination.limit)
      .populate({ path: "by", select: "username" })
      .lean(),
    StockAdjustmentModel.countDocuments(filter),
  ]);
  return pageOf(items, total, pagination);
};

const archivedProduct = () =>
  new AppError(409, "PRODUCT_ARCHIVED", "This product is archived. Restore it before changing it.");

const OPEN_ORDER_STATUSES = ORDER_STATUSES.filter((status) => !isFinalStatus(status));

// Archive: the product leaves the admin list and the shop (isActive: false), and keeps its record,
// so finished orders still refer to it. Refused while any open order contains it. Both steps run in
// one transaction: the product is written first, so a checkout of the same product at the same
// moment conflicts with it and retries. Either the checkout then sees an inactive product, or this
// archive sees the new order and is refused: never both.
export const archiveProduct = async (adminId: string, id: string) => {
  await mongoose.connection.transaction(async (session) => {
    const product = await ProductModel.findById(id).select("deletedAt").session(session).lean();
    if (!product) throw AppError.notFound("Product not found");
    if (product.deletedAt)
      throw new AppError(409, "PRODUCT_ARCHIVED", "This product is already archived");

    await ProductModel.updateOne(
      { _id: id },
      { $set: { deletedAt: new Date(), deletedBy: adminId, isActive: false } },
      { session }
    );
    const open = await OrderModel.countDocuments({
      "items.productId": id,
      status: { $in: OPEN_ORDER_STATUSES },
    }).session(session);
    if (open > 0) {
      throw new AppError(
        409,
        "PRODUCT_IN_OPEN_ORDERS",
        `This product is in ${open} open order${open === 1 ? "" : "s"}. Archive it once ${open === 1 ? "that order is" : "those orders are"} delivered or cancelled.`,
        { openOrders: open }
      );
    }
  });
  return getAdminProduct(id);
};

// Permanent deletion, for clutter that never sold (a mistake, a duplicate, a test). Allowed only when:
// - the admin typed its exact English name (active or archived: owner decision 2026-12-04);
// - no order of any status (archived ones included) and no stock-history record refers to it.
// Otherwise it must stay (archive it): orders, analytics and the stock audit trail keep their product.
// There are no reviews in the schema; carts and wishlists live in the browser (a deleted product in a
// cart is refused at checkout with ITEMS_UNAVAILABLE, as an archived one is).
// One transaction for the checks and the delete. Its images go through the removal queue, whose
// cleanup deletes a file only when no product and no category uses it any more.
export const deleteProductPermanently = async (
  adminId: string,
  id: string,
  confirmName: string
) => {
  let name = "";
  await mongoose.connection.transaction(async (session) => {
    const product = await ProductModel.findById(id)
      .select("nameEn deletedAt images")
      .session(session)
      .lean();
    if (!product) throw AppError.notFound("Product not found");
    if (confirmName !== product.nameEn) {
      throw AppError.badRequest("Invalid input", {
        confirmName: ["Type the product's name exactly as shown to confirm"],
      });
    }
    const [orders, stockAdjustments] = await Promise.all([
      OrderModel.countDocuments({ "items.productId": id }).session(session),
      StockAdjustmentModel.countDocuments({ product: id }).session(session),
    ]);
    if (orders > 0 || stockAdjustments > 0) {
      throw new AppError(
        409,
        "PRODUCT_HAS_HISTORY",
        `This product appears in ${orders} order${orders === 1 ? "" : "s"} and ${stockAdjustments} stock record${stockAdjustments === 1 ? "" : "s"}, so it can't be deleted. Keep it archived: it stays out of the shop and the history stays intact.`,
        { orders, stockAdjustments }
      );
    }
    await queueImageRemoval(
      product.images.map((image) => image.publicId),
      id
    );
    // In the transaction: a checkout of this product at the same moment writes its stock, conflicts with
    // this delete and retries, then finds the product gone (ITEMS_UNAVAILABLE).
    const { deletedCount } = await ProductModel.deleteOne({ _id: id }, { session });
    if (deletedCount !== 1) throw AppError.notFound("Product not found");
    name = product.nameEn;
  });
  logger.info({ productId: id, adminId, name }, "Product permanently deleted");
};

// Restore: back in the admin list, still hidden from the shop until an admin shows it again.
export const restoreProduct = async (id: string) => {
  const restored = await ProductModel.findOneAndUpdate(
    { _id: id, deletedAt: { $ne: null } },
    { $set: { deletedAt: null, deletedBy: null } }
  )
    .select("_id")
    .lean();
  if (!restored) {
    if (!(await ProductModel.exists({ _id: id }))) throw AppError.notFound("Product not found");
    throw new AppError(409, "PRODUCT_NOT_ARCHIVED", "This product is not archived");
  }
  return getAdminProduct(id);
};

// Soft delete: orders and history can still refer to the product.
export const deactivateProduct = async (id: string) => {
  const product = await ProductModel.findByIdAndUpdate(id, { isActive: false })
    .select("_id")
    .lean();
  if (!product) throw AppError.notFound("Product not found");
};
