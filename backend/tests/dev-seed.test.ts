import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startAuthApp } from "./auth-test-app.js";

let t: Awaited<ReturnType<typeof startAuthApp>>;
let seed: typeof import("../src/scripts/dev-catalog/seed-dev-catalog.js");
let DEV_CATALOG: typeof import("../src/scripts/dev-catalog/catalog-data.js").DEV_CATALOG;
let ORIGINAL_DEV_CATALOG: typeof import("../src/scripts/dev-catalog/catalog-data.js").ORIGINAL_DEV_CATALOG;
let EXTRA_DEV_PRODUCTS: typeof import("../src/scripts/dev-catalog/catalog-data-extra.js").EXTRA_DEV_PRODUCTS;
let ProductModel: typeof import("../src/modules/products/product.model.js").ProductModel;
let CategoryModel: typeof import("../src/modules/categories/category.model.js").CategoryModel;
let slugify: typeof import("../src/utils/slugify.js").slugify;

const allProducts = () => DEV_CATALOG.flatMap((category) => category.products);

before(async () => {
  t = await startAuthApp();
  seed = await import("../src/scripts/dev-catalog/seed-dev-catalog.js");
  ({ DEV_CATALOG, ORIGINAL_DEV_CATALOG } =
    await import("../src/scripts/dev-catalog/catalog-data.js"));
  ({ EXTRA_DEV_PRODUCTS } = await import("../src/scripts/dev-catalog/catalog-data-extra.js"));
  ({ ProductModel } = await import("../src/modules/products/product.model.js"));
  ({ CategoryModel } = await import("../src/modules/categories/category.model.js"));
  ({ slugify } = await import("../src/utils/slugify.js"));
});
after(async () => {
  await t.stop();
});

test("the seed catalogue has exactly 200 valid products in 14 non-empty categories", async () => {
  const { createProductSchema } = await import("../src/modules/products/product.schema.js");
  const products = allProducts();

  assert.equal(products.length, 200);
  assert.equal(DEV_CATALOG.length, 14);
  for (const category of DEV_CATALOG) assert.ok(category.products.length > 0, category.name);

  const slugs = products.map((p) => slugify(p.nameEn));
  assert.equal(new Set(slugs).size, 200, "every product slug is unique");
  assert.equal(new Set(products.map((p) => p.nameNp)).size, 200, "every Nepali name is unique");
  assert.equal(new Set(DEV_CATALOG.map((c) => slugify(c.name))).size, 14);

  for (const p of products) {
    const parsed = createProductSchema.safeParse({ ...p, category: "507f1f77bcf86cd799439011" });
    assert.ok(parsed.success, `${p.nameEn}: ${JSON.stringify(parsed.error?.issues)}`);
    assert.ok(Number.isInteger(p.price) && p.price > 0, p.nameEn);
    if (p.offerPrice !== undefined) assert.ok(p.offerPrice < p.price, p.nameEn);
    assert.ok(!("images" in p) && !("shopRating" in p), "no images or ratings in seed data");
  }
  assert.ok(
    products.some((p) => p.stock === 0),
    "some products are out of stock"
  );
  assert.ok(
    products.some((p) => p.offerPrice !== undefined),
    "some products are on offer"
  );
});

test("the original 100 stay first and unchanged; the 100 extras all belong to existing categories", () => {
  const original = ORIGINAL_DEV_CATALOG.flatMap((c) => c.products);
  assert.equal(original.length, 100);
  const names = new Set(ORIGINAL_DEV_CATALOG.map((c) => c.name));
  for (const name of Object.keys(EXTRA_DEV_PRODUCTS))
    assert.ok(names.has(name), `unknown category ${name}`);
  assert.equal(Object.values(EXTRA_DEV_PRODUCTS).flat().length, 100);
  for (const category of DEV_CATALOG) {
    const before = ORIGINAL_DEV_CATALOG.find((c) => c.name === category.name)!.products;
    assert.deepEqual(category.products.slice(0, before.length), before, category.name);
  }
});

test("seeding creates the 14 categories and 200 products, and a second run changes nothing", async () => {
  // Real data that already exists must be left alone, even when a seed slug matches it.
  const fruits = await CategoryModel.create({ name: "Fruits", slug: "fruits" });
  await ProductModel.create({
    nameEn: "Bananas",
    nameNp: "केरा",
    slug: "bananas",
    price: 999,
    unit: "client unit",
    stock: 1,
    category: fruits._id,
  });
  await ProductModel.create({
    nameEn: "Client Special",
    nameNp: "विशेष",
    slug: "client-special",
    price: 1234,
    unit: "1 piece",
    stock: 2,
    category: fruits._id,
  });

  const first = await seed.seedDevCatalog();
  assert.deepEqual(first.categories, { created: 13, reused: 1 });
  assert.deepEqual(first.products, { inserted: 199, skipped: 1, failed: 0 });
  assert.equal(first.seedProductsInDatabase, 200);
  assert.equal(first.expectedSeedProducts, 200, "the expected count comes from the catalogue data");

  const bananas = await ProductModel.findOne({ slug: "bananas" }).lean();
  assert.equal(bananas?.price, 999, "an existing product with a seed slug is not overwritten");
  assert.equal(await ProductModel.countDocuments({ slug: "client-special" }), 1);

  const second = await seed.seedDevCatalog();
  assert.deepEqual(second.categories, { created: 0, reused: 14 });
  assert.deepEqual(second.products, { inserted: 0, skipped: 200, failed: 0 });
  assert.equal(await ProductModel.countDocuments(), 201);
  assert.equal(await CategoryModel.countDocuments(), 14);
});

test("upgrading a database seeded with the original 100 adds the 100 new ones and keeps every ID", async () => {
  // This test's own in-memory database: start it again from only the original catalogue.
  await ProductModel.deleteMany({});
  await CategoryModel.deleteMany({});
  const old = await seed.seedDevCatalog({ catalog: ORIGINAL_DEV_CATALOG });
  assert.deepEqual(old.products, { inserted: 100, skipped: 0, failed: 0 });
  const idsBefore = new Map(
    (await ProductModel.find().select("slug stock price").lean()).map((p) => [p.slug, p])
  );

  const upgrade = await seed.seedDevCatalog();
  assert.deepEqual(upgrade.categories, { created: 0, reused: 14 });
  assert.deepEqual(upgrade.products, { inserted: 100, skipped: 100, failed: 0 });
  for (const [slug, before] of idsBefore) {
    const now = await ProductModel.findOne({ slug }).select("stock price").lean();
    assert.equal(String(now?._id), String(before._id), `${slug} keeps its ID`);
    assert.equal(now?.stock, before.stock, `${slug} keeps its stock`);
    assert.equal(now?.price, before.price, `${slug} keeps its price`);
  }
  assert.equal(await ProductModel.countDocuments(), 200);
});

test("seeded offers keep the EU price-history rule", async () => {
  const ghee = await ProductModel.findOne({ slug: "pure-ghee-500-g" })
    .select("+priceHistory")
    .lean();
  assert.equal(ghee?.offerPrice, 999);
  assert.equal(ghee?.priorLowestPrice, 1149);
});

test("the seed refuses to run in production", async () => {
  await assert.rejects(seed.seedDevCatalog({ isProduction: true }), /production/);
});
