// Production index safety: production doesn't build indexes on startup (it checks them and refuses to
// start if one is missing); the checks are read-only; indexes are created only when explicitly
// authorized; and nothing here ever drops or changes an existing index.
import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { after, before, mock, test } from "node:test";
import { promisify } from "node:util";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";

let mongo: MongoMemoryServer;
let indexes: typeof import("../src/config/indexes.js");
let connectionOptions: typeof import("../src/config/db.js").connectionOptions;
let models: import("../src/config/indexes.js").IndexedModel[];

const MODEL_FILES = [
  "../src/modules/users/user.model.js",
  "../src/modules/auth/refresh-session.model.js",
  "../src/modules/categories/category.model.js",
  "../src/modules/products/product.model.js",
  "../src/modules/orders/order.model.js",
  "../src/modules/orders/idempotency-key.model.js",
  "../src/modules/uploads/upload-ticket.model.js",
];

// A fresh database on the same server, reached with the plain driver (never through Mongoose's models).
const freshDb = (name: string) => mongoose.connection.getClient().db(name);
const indexNames = async (db: ReturnType<typeof freshDb>, collection: string) => {
  try {
    return (await db.collection(collection).indexes()).map((index) => index.name as string).sort();
  } catch {
    return [];
  }
};

before(async () => {
  mongo = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongo.getUri("unused");
  process.env.JWT_SECRET = "test-secret-".repeat(4);
  process.env.NODE_ENV = "test";
  process.env.LOG_LEVEL = "fatal";
  indexes = await import("../src/config/indexes.js");
  ({ connectionOptions } = await import("../src/config/db.js"));
  for (const file of MODEL_FILES) await import(file);
  models = Object.values(mongoose.models) as typeof models;
  // Production options: models compiled on this connection must not build anything by themselves.
  await mongoose.connect(mongo.getUri("prod_like"), connectionOptions("production"));
});

after(async () => {
  await mongoose.disconnect();
  await mongo.stop();
});

test("production turns automatic index and collection creation off; development and tests keep it", () => {
  assert.deepEqual(
    {
      autoIndex: connectionOptions("production").autoIndex,
      autoCreate: connectionOptions("production").autoCreate,
    },
    { autoIndex: false, autoCreate: false }
  );
  for (const nodeEnv of ["development", "test"]) {
    assert.equal(connectionOptions(nodeEnv).autoIndex, true, nodeEnv);
    assert.equal(connectionOptions(nodeEnv).autoCreate, true, nodeEnv);
  }
});

test("with production options, compiling and initializing the models builds nothing", async () => {
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
  const db = mongoose.connection.db!;
  assert.deepEqual(
    await db.listCollections().toArray(),
    [],
    "no collection and no index was created"
  );
});

test("inspection is read-only: an empty database reports every declared index as missing, and stays empty", async () => {
  const db = freshDb("inspect_only");
  const reports = await indexes.inspectIndexes(db, models);
  const { missing, conflicting, extra } = indexes.summarize(reports);
  assert.equal(missing.length, indexes.declaredIndexes(models).length);
  assert.ok(missing.includes("products.sku_unique"));
  assert.ok(missing.includes("users.email_1"));
  assert.deepEqual(conflicting, []);
  assert.deepEqual(extra, []);
  assert.deepEqual(await db.listCollections().toArray(), [], "listIndexes only: nothing created");
});

test("creating the missing indexes makes the report clean, with the schema's options", async () => {
  const db = freshDb("apply_all");
  const created = await indexes.createMissingIndexes(db, await indexes.inspectIndexes(db, models));
  assert.equal(created.length, indexes.declaredIndexes(models).length);
  const after = indexes.summarize(await indexes.inspectIndexes(db, models));
  assert.deepEqual(after, { missing: [], conflicting: [], extra: [] });

  const sku = (await db.collection("products").indexes()).find((i) => i.name === "sku_unique");
  assert.equal(sku?.unique, true);
  assert.deepEqual(sku?.partialFilterExpression, { sku: { $type: "string" } });
  const ttl = (await db.collection("idempotencykeys").indexes()).find((i) => i.key.createdAt === 1);
  assert.equal(ttl?.expireAfterSeconds, 24 * 60 * 60);
  const sessions = (await db.collection("refreshsessions").indexes()).find(
    (i) => i.key.expiresAt === 1
  );
  assert.equal(sessions?.expireAfterSeconds, 0);
});

test("never dropped or changed: extra indexes stay, and an index with different options is reported, not rebuilt", async () => {
  const db = freshDb("protect_existing");
  // A legacy index no schema declares, and a slug index that isn't unique (the schema wants unique).
  await db.collection("categories").createIndex({ legacyField: 1 }, { name: "legacy_1" });
  await db.collection("categories").createIndex({ slug: 1 }, { name: "slug_1" });
  const before = await indexNames(db, "categories");

  const dropIndex = mock.method(mongoose.mongo.Collection.prototype, "dropIndex");
  const dropIndexes = mock.method(mongoose.mongo.Collection.prototype, "dropIndexes");
  try {
    const reports = await indexes.inspectIndexes(db, models);
    const summary = indexes.summarize(reports);
    assert.ok(summary.extra.includes("categories.legacy_1"));
    assert.ok(summary.conflicting.includes("categories.slug_1 (unique)"));
    await indexes.createMissingIndexes(db, reports);
    assert.equal(
      dropIndex.mock.callCount() + dropIndexes.mock.callCount(),
      0,
      "no drop call at all"
    );
  } finally {
    dropIndex.mock.restore();
    dropIndexes.mock.restore();
  }
  const after = await indexNames(db, "categories");
  assert.ok(
    before.every((name) => after.includes(name)),
    "every index that existed still exists"
  );
  const slug = (await db.collection("categories").indexes()).find((i) => i.name === "slug_1");
  assert.equal(slug?.unique, undefined, "the mismatched index was left exactly as it was");
});

test("creating indexes needs --apply and --database naming the connected database", () => {
  assert.deepEqual(indexes.parseIndexCommand([]), { apply: false, database: undefined });
  assert.throws(() => indexes.parseIndexCommand(["--force"]), /Unknown argument/);
  assert.doesNotThrow(() => indexes.assertApplyAuthorized(indexes.parseIndexCommand([]), "malta"));
  assert.throws(
    () => indexes.assertApplyAuthorized(indexes.parseIndexCommand(["--apply"]), "malta"),
    /needs --database=malta/
  );
  assert.throws(
    () =>
      indexes.assertApplyAuthorized(
        indexes.parseIndexCommand(["--apply", "--database=other"]),
        "malta"
      ),
    /Nothing was created/
  );
  assert.doesNotThrow(() =>
    indexes.assertApplyAuthorized(
      indexes.parseIndexCommand(["--apply", "--database=malta"]),
      "malta"
    )
  );
});

// The real startup path in production mode, in a child process (NODE_ENV is read once, at import).
const startInProduction = (database: string) =>
  promisify(execFile)(
    process.execPath,
    [
      "--import",
      "tsx",
      "--input-type=module",
      "-e",
      'await import("./src/modules/products/product.model.js"); const { connectDB } = await import("./src/config/db.js"); await connectDB(); console.log("STARTED"); process.exit(0);',
    ],
    {
      env: {
        ...process.env,
        DOTENV_CONFIG_PATH: "/nonexistent/.env", // never read a real env file
        NODE_ENV: "production",
        MONGODB_URI: mongo.getUri(database),
        JWT_SECRET: "j".repeat(40),
        TWO_FACTOR_SECRET: "t".repeat(40),
        SMTP_HOST: "smtp.example.test",
        SMTP_PORT: "587",
        SMTP_USER: "user",
        SMTP_PASS: "pass",
        MAIL_FROM: "shop@example.test",
        ORDER_NOTIFY_EMAIL: "orders@example.test",
        GOOGLE_CLIENT_ID: "test-client",
        CLOUDINARY_CLOUD_NAME: "test-cloud",
        CLOUDINARY_API_KEY: "key",
        CLOUDINARY_API_SECRET: "secret",
        TRUST_PROXY_HOPS: "1",
        CLIENT_URL: "https://shop.example.test",
        LOG_LEVEL: "info",
      },
    }
  );

test("production startup refuses to run with missing indexes, and creates none itself", async () => {
  await assert.rejects(
    startInProduction("prod_start_empty"),
    (err: { code?: number; stdout?: string }) => {
      assert.equal(err.code, 1);
      assert.match(err.stdout ?? "", /Database indexes are not ready/);
      assert.match(err.stdout ?? "", /products\.sku_unique/);
      return true;
    }
  );
  assert.deepEqual(
    await freshDb("prod_start_empty").listCollections().toArray(),
    [],
    "nothing was built"
  );
});

test("production startup runs once the indexes exist", async () => {
  const db = freshDb("prod_start_ready");
  const productModel = models.filter((model) => model.collection.collectionName === "products");
  await indexes.createMissingIndexes(db, await indexes.inspectIndexes(db, productModel));
  const { stdout } = await startInProduction("prod_start_ready");
  assert.match(stdout, /STARTED/);
});
