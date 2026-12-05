import { Schema, model } from "mongoose";

export type CategoryImage = {
  url: string;
  // Cloudinary's id for the file (categories/<id>), needed to delete it when the image is replaced.
  publicId: string;
};

export type Category = {
  name: string;
  slug: string;
  isActive: boolean;
  image?: CategoryImage; // optional; absent when the category has none
};

const categorySchema = new Schema<Category>({
  name: { type: String, required: true, trim: true },
  slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
  isActive: { type: Boolean, default: true, required: true },
  // A reference to the uploaded file, never the file itself. No index: there are few categories, and
  // only the image cleanup looks a category up by it.
  image: {
    type: new Schema<CategoryImage>(
      { url: { type: String, required: true }, publicId: { type: String, required: true } },
      { _id: false }
    ),
    default: undefined,
  },
});

// Public category list: active categories sorted by name.
categorySchema.index({ isActive: 1, name: 1 });
// Admin category list: includes hidden categories, so it doesn't filter on isActive.
categorySchema.index({ name: 1 });

export const CategoryModel = model<Category>("Category", categorySchema);
