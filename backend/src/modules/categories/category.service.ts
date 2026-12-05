import { AppError } from "../../utils/app-error.js";
import type { PaginationQuery } from "../../utils/common.schema.js";
import { pageOf, skipFor } from "../../utils/pagination.js";
import { slugify } from "../../utils/slugify.js";
import {
  assertImagesAllowed,
  claimUploadTickets,
  queueImageRemoval,
} from "../uploads/upload.service.js";
import mongoose from "mongoose";
import { logger } from "../../utils/logger.js";
import { ProductModel } from "../products/product.model.js";
import { CategoryModel } from "./category.model.js";
import type { CreateCategoryInput, UpdateCategoryInput } from "./category.schema.js";

const ADMIN_FIELDS = "name slug isActive image";
// The public list shows the image url only, never its Cloudinary id.
const PUBLIC_FIELDS = "name slug image.url";

const listCategories = async (
  filter: { isActive?: boolean },
  fields: string,
  pagination: PaginationQuery
) => {
  const [items, total] = await Promise.all([
    CategoryModel.find(filter)
      .select(fields)
      .sort({ name: 1 })
      .skip(skipFor(pagination))
      .limit(pagination.limit)
      .lean(),
    CategoryModel.countDocuments(filter),
  ]);
  return pageOf(items, total, pagination);
};

export const listActiveCategories = (pagination: PaginationQuery) =>
  listCategories({ isActive: true }, PUBLIC_FIELDS, pagination);

export const listAllCategories = (pagination: PaginationQuery) =>
  listCategories({}, ADMIN_FIELDS, pagination);

// Rely on the unique index, not a prior lookup: two parallel requests can't both pass.
const rethrowDuplicateAsConflict = (err: unknown): never => {
  if ((err as { code?: number }).code === 11000) {
    throw AppError.conflict("A category with this name already exists");
  }
  throw err;
};

// A new image (one the category doesn't already have) gets the same treatment as a product image: its
// upload ticket is claimed, so the cleanup can't delete it mid-save, then Cloudinary's record of the
// stored file is checked (format, size, pixels). A rejected file is queued for deletion.
const assertNewImageAllowed = async (publicId: string) => {
  await claimUploadTickets([publicId]);
  await assertImagesAllowed([publicId], "image");
};

export const createCategory = async ({ name, image }: CreateCategoryInput) => {
  if (image) await assertNewImageAllowed(image.publicId);
  const category = await CategoryModel.create({
    name,
    slug: slugify(name),
    ...(image && { image }),
  }).catch(rethrowDuplicateAsConflict);
  return {
    _id: category._id,
    name: category.name,
    slug: category.slug,
    isActive: category.isActive,
    ...(category.image && {
      image: { url: category.image.url, publicId: category.image.publicId },
    }),
  };
};

export const updateCategory = async (
  id: string,
  { name, isActive, image }: UpdateCategoryInput
) => {
  if (image !== undefined) {
    const current = await CategoryModel.findById(id).select("image").lean();
    if (!current) throw AppError.notFound("Category not found");
    const previous = current.image?.publicId;
    if (image && image.publicId !== previous) await assertNewImageAllowed(image.publicId);
    // A replaced or removed image is queued, never deleted here: the cleanup deletes it after the grace
    // period unless something uses it again. Queued before the save, so a crash can't lose the request;
    // if the save fails, the cleanup sees the image still on the category and only drops the ticket.
    if (previous && previous !== image?.publicId) await queueImageRemoval([previous]);
  }
  const set = {
    // The slug follows the name, so its unique index also blocks renaming onto another category.
    ...(name !== undefined && { name, slug: slugify(name) }),
    ...(isActive !== undefined && { isActive }),
    ...(image && { image }),
  };
  const category = await CategoryModel.findByIdAndUpdate(
    id,
    {
      ...(Object.keys(set).length > 0 && { $set: set }),
      // null removes the field, rather than storing an empty image.
      ...(image === null && { $unset: { image: 1 } }),
    },
    { returnDocument: "after", runValidators: true }
  )
    .select(ADMIN_FIELDS)
    .lean()
    .catch(rethrowDuplicateAsConflict);

  if (!category) throw AppError.notFound("Category not found");
  return category;
};

// Soft delete. Products keep their own isActive, so reactivating restores them as they were.
export const deactivateCategory = (id: string) => updateCategory(id, { isActive: false });

const categoryHasProducts = (products: number) =>
  new AppError(
    409,
    "CATEGORY_HAS_PRODUCTS",
    `This category still has ${products} product${products === 1 ? "" : "s"} (active, hidden or archived), so it can't be deleted. Move or delete those products first, or hide the category instead.`,
    { products }
  );

// Permanent deletion of an empty category, after the admin typed its exact name. Any product (active,
// hidden or archived) blocks it; products are never moved, detached or deleted. The schema has no
// category hierarchy, and nothing else refers to a category. The check and the delete share a
// transaction; a product saved into this category at the same moment (its existence check ran just
// before the delete) is caught by a re-check afterwards, which puts the category back exactly as it was
// and refuses. The image goes through the removal queue (deleted only when nothing uses it).
export const deleteCategoryPermanently = async (
  adminId: string,
  id: string,
  confirmName: string
) => {
  let deleted: Record<string, unknown> | null = null;
  await mongoose.connection.transaction(async (session) => {
    const category = await CategoryModel.findById(id).session(session).lean();
    if (!category) throw AppError.notFound("Category not found");
    if (confirmName !== category.name) {
      throw AppError.badRequest("Invalid input", {
        confirmName: ["Type the category's name exactly as shown to confirm"],
      });
    }
    const products = await ProductModel.countDocuments({ category: id }).session(session);
    if (products > 0) throw categoryHasProducts(products);
    if (category.image?.publicId) await queueImageRemoval([category.image.publicId]);
    await CategoryModel.deleteOne({ _id: id }, { session });
    deleted = category as unknown as Record<string, unknown>;
  });
  const late = await ProductModel.countDocuments({ category: id });
  if (late > 0 && deleted) {
    await CategoryModel.collection.insertOne(deleted);
    throw categoryHasProducts(late);
  }
  logger.info({ categoryId: id, adminId }, "Category permanently deleted");
};
