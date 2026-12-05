import { z } from "zod";
import { slugify } from "../../utils/slugify.js";
import { cloudinaryImageSchema } from "../uploads/image.schema.js";

const name = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine((value) => slugify(value) !== "", "Must contain a letter or number");

// An image uploaded with a category signature (categories/ folder). null removes it on edit.
const image = cloudinaryImageSchema("category").nullable().optional();

export const createCategorySchema = z.strictObject({ name, image });

export const updateCategorySchema = z
  .strictObject({
    name: name.optional(),
    isActive: z.boolean().optional(),
    image,
  })
  .refine((body) => Object.keys(body).length > 0, "Send at least one field to update");

// DELETE /admin/categories/:id: the admin types the category's exact name. Strict, so no cascade or
// other options can be passed.
export const deleteCategorySchema = z.strictObject({ confirmName: z.string().min(1).max(100) });

export type CreateCategoryInput = z.infer<typeof createCategorySchema>;
export type UpdateCategoryInput = z.infer<typeof updateCategorySchema>;
