// The admin product form's checks and API-error mapping (backend/API.md → Products). The backend stays
// the authority and re-checks everything; these give each field its own message before and after saving.
import { ApiError, apiErrorMessage } from "./api/client.ts";
import { eurosToCents, parseWholeNumber } from "./money.ts";
import type { AdminProduct, ProductImage, ProductWriteInput } from "../types/product.ts";

// Low stock is 1 to 5 units (the backend's stockStatus=low).
export const LOW_STOCK_MAX = 5;

// The backend's SKU rule (product.schema.ts): trimmed, upper-case, 1–64 of A–Z, 0–9, ".", "_", "-",
// starting with a letter or digit.
const SKU_PATTERN = /^[A-Z0-9][A-Z0-9._-]{0,63}$/;
export const normalizeSku = (value: string) => value.trim().toUpperCase();

export type ProductFormValues = {
  nameEn: string;
  nameNp: string;
  category: string;
  price: string; // euros, as typed
  offerPrice: string; // euros, or empty for none
  costPrice: string; // purchase cost in euros, or empty when unknown (admin-only)
  unit: string;
  stock: string;
  sku: string; // empty for none
  description: string;
  shopRating: string; // empty for none
  isFeatured: boolean;
  isActive: boolean;
};

export type ProductField =
  | "nameEn"
  | "nameNp"
  | "category"
  | "unit"
  | "sku"
  | "price"
  | "offerPrice"
  | "costPrice"
  | "stock"
  | "shopRating"
  | "images"
  | "description";
export type ProductFieldErrors = Partial<Record<ProductField, string>>;

// Top to bottom, as on the form: the first field with an error gets the focus.
export const PRODUCT_FIELD_ORDER: ProductField[] = [
  "nameEn",
  "nameNp",
  "category",
  "unit",
  "sku",
  "price",
  "offerPrice",
  "costPrice",
  "stock",
  "shopRating",
  "images",
  "description",
];

// Every field is checked (not just the first problem), so the admin sees everything to fix at once.
export const validateProductForm = (
  values: ProductFormValues,
  images: ProductImage[]
): { input: ProductWriteInput | null; errors: ProductFieldErrors } => {
  const errors: ProductFieldErrors = {};
  const price = eurosToCents(values.price);
  const offerPrice = values.offerPrice.trim() ? eurosToCents(values.offerPrice) : null;
  // Empty means unknown: gross profit then shows as unavailable, never as if the cost were zero.
  const costPrice = values.costPrice.trim() ? eurosToCents(values.costPrice.trim()) : null;
  // Number("") is 0: an emptied Stock field would otherwise save the product as out of stock.
  const stock = parseWholeNumber(values.stock);
  const shopRating = values.shopRating.trim() ? Number(values.shopRating) : null;
  const sku = normalizeSku(values.sku);

  if (!values.nameEn.trim()) errors.nameEn = "Enter the English name.";
  // if (!values.nameNp.trim()) errors.nameNp = "Enter the Nepali name.";
  if (values.nameNp.trim() && values.nameNp.trim().length > 150) {
  errors.nameNp = "Nepali name must be 150 characters or less.";
}
  if (!values.category) errors.category = "Choose a category.";
  if (!values.unit.trim()) errors.unit = "Enter the unit, for example 1 kg or 500 ml.";
  if (sku && !SKU_PATTERN.test(sku)) {
    errors.sku = "Use 1–64 letters, digits, dots, dashes or underscores, starting with a letter or digit.";
  }
  if (price === null || price <= 0) errors.price = "Enter a price in euros above 0, for example 4.50.";
  if (values.offerPrice.trim() && offerPrice === null) {
    errors.offerPrice = "Enter the offer price in euros, for example 3.99, or leave it empty.";
  } else if (offerPrice !== null && price !== null && offerPrice >= price) {
    errors.offerPrice = "The offer price must be lower than the regular price.";
  }
  if (values.costPrice.trim() && (costPrice === null || costPrice <= 0)) {
    errors.costPrice = "Enter the purchase cost in euros above 0, for example 2.40, or leave it empty.";
  }
  if (stock === null) errors.stock = "Enter the stock as a whole number, 0 or more.";
  if (shopRating !== null && !(shopRating >= 1 && shopRating <= 5)) {
    errors.shopRating = "Enter a rating from 1 to 5, or leave it empty.";
  }

  if (Object.keys(errors).length > 0) return { input: null, errors };
  return {
    errors,
    input: {
      nameEn: values.nameEn.trim(),
      nameNp: values.nameNp.trim(),
      category: values.category,
      price: price as number,
      offerPrice,
      costPrice,
      unit: values.unit.trim(),
      stock: stock as number,
      sku: sku || null,
      description: values.description.trim(),
      images,
      shopRating,
      isFeatured: values.isFeatured,
      isActive: values.isActive,
    },
  };
};

const FIELD_FROM_API: Record<string, ProductField> = {
  nameEn: "nameEn",
  nameNp: "nameNp",
  category: "category",
  unit: "unit",
  sku: "sku",
  price: "price",
  offerPrice: "offerPrice",
  costPrice: "costPrice",
  stock: "stock",
  expectedStock: "stock",
  stockReason: "stock",
  shopRating: "shopRating",
  images: "images",
  description: "description",
};

const sentence = (text: string) => (/[.!?]$/.test(text) ? text : `${text}.`);

// Where a failed save's error belongs: a field (validation details, a taken SKU or English name, a stock
// that changed meanwhile) or the form as a whole (network, permissions, anything else).
export const productSaveErrors = (err: unknown): { fields: ProductFieldErrors; form: string } => {
  if (err instanceof ApiError && err.code === "STOCK_CHANGED") {
    const current = (err.details as { currentStock?: unknown } | undefined)?.currentStock;
    const now = typeof current === "number" ? ` It is now ${current}.` : "";
    return {
      fields: {
        stock: `The stock changed after you opened this product, for example because of an order.${now} Check the number and save again.`,
      },
      form: "",
    };
  }
  if (err instanceof ApiError && err.details && typeof err.details === "object") {
    const fields: ProductFieldErrors = {};
    let unplaced = false;
    for (const [key, messages] of Object.entries(err.details as Record<string, unknown>)) {
      const field = FIELD_FROM_API[key.split(".")[0]];
      const first = Array.isArray(messages) && typeof messages[0] === "string" ? messages[0] : "";
      if (field && first) fields[field] ??= sentence(first);
      else unplaced = true;
    }
    if (Object.keys(fields).length > 0) return { fields, form: unplaced ? apiErrorMessage(err) : "" };
  }
  return { fields: {}, form: apiErrorMessage(err, "Could not save the product.") };
};

export const STOCK_REASON_MAX = 200;

// The reason is optional; only its length can be wrong (the backend allows 1–200 after trimming).
export const stockReasonProblem = (reason: string): string | undefined =>
  reason.trim().length > STOCK_REASON_MAX
    ? `Keep the reason to ${STOCK_REASON_MAX} characters or fewer.`
    : undefined;

// The fields an edit changed, so PATCH sends only those. A stock change carries the stock the form was
// loaded with (expectedStock): the backend refuses it if an order changed the stock meanwhile. It also
// carries the admin's optional reason, which the stock history shows.
export const changedProductFields = (
  product: AdminProduct,
  input: ProductWriteInput,
  stockReason = ""
): Partial<ProductWriteInput> => {
  const current: ProductWriteInput = {
    nameEn: product.nameEn,
    nameNp: product.nameNp,
    category: product.category._id,
    price: product.price,
    offerPrice: product.offerPrice,
    costPrice: product.costPrice ?? null,
    unit: product.unit,
    stock: product.stock,
    sku: product.sku ?? null,
    description: product.description,
    images: product.images,
    shopRating: product.shopRating,
    isFeatured: product.isFeatured,
    isActive: product.isActive,
  };
  const changes = Object.fromEntries(
    Object.entries(input).filter(
      ([key, value]) => JSON.stringify(value) !== JSON.stringify(current[key as keyof ProductWriteInput])
    )
  ) as Partial<ProductWriteInput>;
  if (changes.stock !== undefined) {
    changes.expectedStock = product.stock;
    // The backend only takes a reason together with a stock change.
    const reason = stockReason.trim();
    if (reason) changes.stockReason = reason;
  }
  return changes;
};
