// Imports a planned client catalogue (ashok-plan.ts). Insert-only and idempotent: a product whose slug
// already exists is never updated, so a re-run can't reset stock or prices. A slug that belongs to a
// generated development product is reported as a conflict, not forced: client names are kept as
// written, and generated products are never renamed or deleted.
import { CategoryModel } from "../../modules/categories/category.model.js";
import { createCategory } from "../../modules/categories/category.service.js";
import { ProductModel } from "../../modules/products/product.model.js";
import { createProductSchema } from "../../modules/products/product.schema.js";
import { createProduct } from "../../modules/products/product.service.js";
import { slugify } from "../../utils/slugify.js";
import { DEV_CATALOG } from "../dev-catalog/catalog-data.js";
import { DEV_PLACEHOLDER_STOCK, type ImportPlan } from "./ashok-plan.js";

export type ImportSummary = {
  categoriesCreated: string[];
  inserted: number;
  insertedHiddenAlcohol: number;
  alreadyPresent: number;
  conflictsWithGenerated: { row: number; name: string; existing: string }[];
  failed: { row: number; name: string; error: string }[];
};

const GENERATED_SLUGS = new Set(
  DEV_CATALOG.flatMap((c) => c.products.map((p) => slugify(p.nameEn)))
);

export const importClientCatalog = async (plan: ImportPlan): Promise<ImportSummary> => {
  const summary: ImportSummary = {
    categoriesCreated: [],
    inserted: 0,
    insertedHiddenAlcohol: 0,
    alreadyPresent: 0,
    conflictsWithGenerated: [],
    failed: [],
  };

  const categoryIds = new Map<string, string>();
  for (const name of new Set(plan.eligible.map((p) => p.category))) {
    const found = await CategoryModel.findOne({ slug: slugify(name) })
      .select("_id")
      .lean();
    if (found) categoryIds.set(name, String(found._id));
    else {
      categoryIds.set(name, String((await createCategory({ name }))._id));
      summary.categoriesCreated.push(name);
    }
  }

  const existing = new Map(
    (
      await ProductModel.find({ slug: { $in: plan.eligible.map((p) => p.slug) } })
        .select("slug nameEn")
        .lean()
    ).map((p) => [p.slug, p.nameEn])
  );

  for (const p of plan.eligible) {
    const current = existing.get(p.slug);
    if (current !== undefined) {
      if (GENERATED_SLUGS.has(p.slug)) {
        summary.conflictsWithGenerated.push({ row: p.row, name: p.nameEn, existing: current });
      } else {
        summary.alreadyPresent++;
      }
      continue;
    }
    try {
      await createProduct(
        createProductSchema.parse({
          nameEn: p.nameEn,
          nameNp: p.nameNp,
          price: p.price,
          unit: p.unit,
          stock: DEV_PLACEHOLDER_STOCK,
          category: categoryIds.get(p.category),
          isActive: !p.alcohol,
        })
      );
      summary.inserted++;
      if (p.alcohol) summary.insertedHiddenAlcohol++;
    } catch (err) {
      summary.failed.push({ row: p.row, name: p.nameEn, error: (err as Error).message });
    }
  }
  return summary;
};

// Slugs of the client products in a plan: the way to tell them from generated products without a
// schema change (the price list is the source of truth for which products are the client's).
export const clientSlugs = (plan: ImportPlan) => new Set(plan.eligible.map((p) => p.slug));
