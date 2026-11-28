import type { QueryFilter, SortOrder, Types } from "mongoose";
import { AppError } from "../../utils/app-error.js";
import type { PaginationQuery } from "../../utils/common.schema.js";
import { pageOf, skipFor } from "../../utils/pagination.js";
import { slugify } from "../../utils/slugify.js";
import { CategoryModel } from "../categories/category.model.js";
import {
  assertImagesAllowed,
  claimUploadTickets,
  queueImageRemoval,
} from "../uploads/upload.service.js";
import { ProductModel, type Product } from "./product.model.js";
import { applyPriceRules } from "./product.pricing.js";
import type {
  AdminProductQuery,
  CreateProductInput,
  PublicProductQuery,
  UpdateProductInput,
} from "./product.schema.js";

const LIST_FIELDS =
  "nameEn nameNp slug price offerPrice priorLowestPrice unit stock category shopRating isFeatured";
const PUBLIC_LIST_FIELDS = `${LIST_FIELDS} images.url`;
const PUBLIC_DETAIL_FIELDS = `${PUBLIC_LIST_FIELDS} description`;
const ADMIN_FIELDS = `${LIST_FIELDS} images description isActive createdAt updatedAt`;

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

const searchRanking = async (filter: QueryFilter<Product>, q: string) => {
  const terms = q.split(/\s+/).filter(Boolean).slice(0, MAX_SEARCH_TERMS);
  // Every typed word must start a word in the English or the Nepali name.
  const everyTermStartsAWord = {
    $and: terms.map((term) => ({
      $or: [{ nameEn: wordStart(term) }, { nameNp: wordStart(term) }],
    })),
  };
  const [textHits, prefixHits] = await Promise.all([
    ProductModel.find({ ...filter, $text: { $search: q } }, { score: { $meta: "textScore" } })
      .select("_id")
      .sort({ score: { $meta: "textScore" } })
      .limit(SEARCH_CAP)
      .lean<{ _id: Types.ObjectId; score: number }[]>(),
    ProductModel.find({ ...filter, ...everyTermStartsAWord })
      .select("_id")
      .limit(SEARCH_CAP)
      .lean<{ _id: Types.ObjectId }[]>(),
  ]);

  const scores = new Map<string, number>();
  for (const { _id, score } of textHits) scores.set(String(_id), score);
  for (const { _id } of prefixHits) {
    scores.set(String(_id), (scores.get(String(_id)) ?? 0) + PREFIX_SCORE);
  }
  // Best first; equal scores newest first (an ObjectId's hex starts with its creation time).
  return [...scores]
    .sort(([a, x], [b, y]) => y - x || (b > a ? 1 : b < a ? -1 : 0))
    .map(([id]) => id);
};

const listProducts = async (
  filter: QueryFilter<Product>,
  fields: string,
  categoryFields: string,
  pagination: PaginationQuery & { q?: string | undefined }
) => {
  if (pagination.q) {
    const ranked = await searchRanking(filter, pagination.q);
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

  const sort: Record<string, SortOrder> = { createdAt: -1, _id: -1 };
  const [items, total] = await Promise.all([
    ProductModel.find(filter)
      .select(fields)
      .sort(sort)
      .skip(skipFor(pagination))
      .limit(pagination.limit)
      .populate({ path: "category", select: categoryFields })
      .lean(),
    ProductModel.countDocuments(filter),
  ]);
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

export const listAdminProducts = ({ category, isActive, ...rest }: AdminProductQuery) =>
  listProducts(
    {
      ...(category && { category }),
      ...(isActive !== undefined && { isActive }),
    },
    ADMIN_FIELDS,
    "name slug isActive",
    rest
  );

export const getAdminProduct = async (id: string) => {
  const product = await ProductModel.findById(id)
    .select(ADMIN_FIELDS)
    .populate({ path: "category", select: "name slug isActive" })
    .lean();

  if (!product) throw AppError.notFound("Product not found");
  return product;
};

const assertCategoryExists = async (id: string) => {
  if (!(await CategoryModel.exists({ _id: id }))) {
    throw AppError.badRequest("Invalid input", { category: ["Category not found"] });
  }
};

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

export const createProduct = async (input: CreateProductInput) => {
  await assertCategoryExists(input.category);
  await assertNewImagesAllowed(input.images);

  const product = new ProductModel({ ...input, slug: slugify(input.nameEn) });
  applyPriceRules(product, null);
  await product.save().catch((err: unknown) => {
    // Rely on the unique index, not a prior lookup: two parallel requests can't both pass.
    if ((err as { code?: number }).code === 11000) {
      throw AppError.conflict("A product with this English name already exists");
    }
    throw err;
  });
  return getAdminProduct(product.id);
};

export const updateProduct = async (id: string, input: UpdateProductInput) => {
  if (input.category) await assertCategoryExists(input.category);

  const product = await ProductModel.findById(id).select("+priceHistory");
  if (!product) throw AppError.notFound("Product not found");
  // After the 404 check, so editing a missing product never calls Cloudinary or deletes an upload.
  await assertNewImagesAllowed(input.images);

  const previousPrice = product.offerPrice ?? product.price;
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
  applyPriceRules(product, previousPrice);
  await product.save(); // save() runs the model's offer price check against the stored price
  return getAdminProduct(id);
};

// Soft delete: orders and history can still refer to the product.
export const deactivateProduct = async (id: string) => {
  const product = await ProductModel.findByIdAndUpdate(id, { isActive: false })
    .select("_id")
    .lean();
  if (!product) throw AppError.notFound("Product not found");
};
