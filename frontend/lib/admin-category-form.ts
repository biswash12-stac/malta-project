// What a category edit changed, so PATCH /categories/:id sends only those fields (backend/API.md →
// Categories). The image is compared by its Cloudinary id: a new one replaces it, null removes it.
import type { AdminCategory, CategoryImage } from "../types/category.ts";

export type CategoryFormValues = {
  name: string;
  isActive: boolean;
  image: CategoryImage | null;
};

export type CategoryChanges = { name?: string; isActive?: boolean; image?: CategoryImage | null };

export const categoryChanges = (current: AdminCategory, values: CategoryFormValues): CategoryChanges => {
  const changes: CategoryChanges = {};
  if (values.name !== current.name) changes.name = values.name;
  if (values.isActive !== current.isActive) changes.isActive = values.isActive;
  if ((values.image?.publicId ?? null) !== (current.image?.publicId ?? null)) changes.image = values.image;
  return changes;
};
