// Query plans for the admin product list (explain "executionStats"), on representative data: 2,000
// products in 12 categories, with SKUs on a quarter of them and stock from 0 to 200. Checks that the
// intended indexes are actually used, and that sorts without an index stay bounded (top-k, in memory).
// The test server is mongodb-memory-server's binary; malta_dev's own plans were also checked read-only.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

let mongo: MongoMemoryServer;
let ProductModel: typeof import("../src/modules/products/product.model.js").ProductModel;
let exactSkuFilter: typeof import("../src/modules/products/product.service.js").exactSkuFilter;
const COUNT = 2000;
let categoryIds: mongoose.Types.ObjectId[] = [];
let someId: mongoose.Types.ObjectId;

type Plan = {
  stage: string;
  indexName?: string;
  limitAmount?: number;
  inputStage?: Plan;
  inputStages?: Plan[];
  queryPlan?: Plan;
};
const stages = (plan: Plan | undefined, acc: Plan[] = []): Plan[] => {
  if (!plan) return acc;
  if (plan.queryPlan) return stages(plan.queryPlan, acc);
  acc.push(plan);
  stages(plan.inputStage, acc);
  for (const s of plan.inputStages ?? []) stages(s, acc);
  return acc;
};
const explain = async (query: mongoose.Query<unknown, unknown>) => {
  const ex = (await query.explain("executionStats")) as unknown as {
    queryPlanner: { winningPlan: Plan };
    executionStats: { totalDocsExamined: number; totalKeysExamined: number; nReturned: number };
  };
  const plan = stages(ex.queryPlanner.winningPlan);
  return {
    names: plan.map((p) => p.stage + (p.indexName ? `(${p.indexName})` : "")),
    sort: plan.find((p) => p.stage === "SORT"),
    stats: ex.executionStats,
  };
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  // The product model loads the validated environment. Set it here, as the other test files do, so the
  // test never depends on backend/.env (absent in CI) and never sees its real values.
  process.env.MONGODB_URI = mongo.getUri("plans");
  process.env.JWT_SECRET = "test-secret-".repeat(4);
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "fatal";
  process.env.TRUST_PROXY_HOPS = "1";
  await mongoose.connect(mongo.getUri("plans"));
  ({ ProductModel } = await import("../src/modules/products/product.model.js"));
  ({ exactSkuFilter } = await import("../src/modules/products/product.service.js"));
  await ProductModel.syncIndexes();

  categoryIds = Array.from({ length: 12 }, () => new mongoose.Types.ObjectId());
  const start = Date.UTC(2026, 0, 1);
  await ProductModel.insertMany(
    Array.from({ length: COUNT }, (_, i) => ({
      nameEn: `Product ${String(i).padStart(4, "0")} ${["rice", "tea", "dal", "oil"][i % 4]}`,
      nameNp: "उत्पादन",
      slug: `product-${i}`,
      price: 100 + ((i * 37) % 5000),
      unit: "1 kg",
      stock: i % 10 === 0 ? 0 : (i * 13) % 200, // about 10% out of stock
      category: categoryIds[i % categoryIds.length],
      isActive: i % 7 !== 0,
      ...(i % 4 === 0 && { sku: `SKU-${i}` }),
      createdAt: new Date(start + i * 60_000),
    })),
    { lean: true }
  );
  someId = (await ProductModel.findOne().select("_id").lean())!._id;
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

const NEWEST = { createdAt: -1, _id: -1 } as const;

test("the default admin list reads 20 entries of the newest-first index, with no sort stage", async () => {
  const { names, sort, stats } = await explain(ProductModel.find({}).sort(NEWEST).limit(20));
  assert.ok(names.includes("IXSCAN(createdAt_-1__id_-1)"), names.join(" < "));
  assert.equal(sort, undefined, "no in-memory sort");
  assert.equal(stats.totalDocsExamined, 20);
});

test("category and visibility filters use their own indexes, with no sort stage", async () => {
  const byCategory = await explain(
    ProductModel.find({ category: categoryIds[0] }).sort(NEWEST).limit(20)
  );
  assert.ok(
    byCategory.names.includes("IXSCAN(category_1_createdAt_-1__id_-1)"),
    byCategory.names.join(" < ")
  );
  assert.equal(byCategory.sort, undefined);
  assert.equal(byCategory.stats.totalDocsExamined, 20);

  const visible = await explain(ProductModel.find({ isActive: true }).sort(NEWEST).limit(20));
  assert.ok(
    visible.names.includes("IXSCAN(isActive_1_createdAt_-1__id_-1)"),
    visible.names.join(" < ")
  );
  assert.equal(visible.sort, undefined);
});

test("an exact-SKU search uses the sku_unique index and reads one product", async () => {
  const { names, stats } = await explain(ProductModel.find(exactSkuFilter("SKU-8")));
  assert.ok(
    names.includes("IXSCAN(sku_unique)"),
    `the partial index must be used, got ${names.join(" < ")}`
  );
  assert.equal(stats.totalDocsExamined, 1);
  assert.equal(stats.nReturned, 1);
});

test("the stock guard's conditional write finds its product through _id", async () => {
  const { names, stats } = await explain(ProductModel.find({ _id: someId, stock: 0 }));
  assert.ok(
    names.some((n) => n === "IXSCAN(_id_)" || n === "IDHACK" || n === "EXPRESS_IXSCAN"),
    names.join(" < ")
  );
  assert.ok(stats.totalDocsExamined <= 1);
});

test("price, stock and name sorts have no index: a bounded top-20 in-memory sort, not a full sort", async () => {
  for (const [label, sort, collation] of [
    ["price", { price: 1, _id: 1 }, undefined],
    ["stock", { stock: -1, _id: -1 }, undefined],
    ["name", { nameEn: 1, _id: 1 }, { locale: "en", strength: 2 }],
  ] as const) {
    const query = ProductModel.find({}).sort(sort).skip(0).limit(20);
    if (collation) query.collation(collation);
    const { sort: sortStage, stats } = await explain(query);
    assert.ok(sortStage, `${label}: an in-memory sort (documented: no index for this sort)`);
    assert.equal(
      sortStage.limitAmount,
      20,
      `${label}: top-k sort keeps only 20 documents in memory`
    );
    assert.equal(stats.nReturned, 20);
    assert.ok(stats.totalDocsExamined <= COUNT, `${label}: reads the collection once`);
  }
});

test("stock-status filters read the collection through the newest-first index (documented: no stock index)", async () => {
  const { names, sort, stats } = await explain(
    ProductModel.find({ stock: 0 }).sort(NEWEST).limit(20)
  );
  assert.ok(names.includes("IXSCAN(createdAt_-1__id_-1)"), names.join(" < "));
  assert.equal(sort, undefined, "order still comes from the index");
  // About 10% of products are out of stock, so a page of 20 is found after about 200 entries.
  assert.ok(stats.totalDocsExamined <= 400, `examined ${stats.totalDocsExamined}`);
});
