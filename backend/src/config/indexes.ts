// Index safety. Compares the indexes the schemas declare with the ones that exist, read-only, and
// creates only the missing ones when explicitly asked. It never drops an index, and never changes one
// whose options differ from the schema: those are reported for a person to decide.
//
// Production doesn't build indexes on startup (autoIndex is off, config/db.ts); it checks them and refuses
// to start if one is missing. Indexes are created deliberately with src/scripts/db-indexes.ts.
import type mongoose from "mongoose";

type Db = NonNullable<mongoose.Connection["db"]>;
// What the checks need from a model: its schema's declared indexes and its collection name.
export type IndexedModel = Pick<mongoose.Model<unknown>, "schema" | "collection">;
type IndexKey = Record<string, unknown>;
type ExistingIndex = {
  name: string;
  key: IndexKey;
  unique?: boolean;
  sparse?: boolean;
  partialFilterExpression?: unknown;
  expireAfterSeconds?: number;
  weights?: Record<string, number>;
};

export type DeclaredIndex = {
  collection: string;
  key: IndexKey;
  options: Record<string, unknown>;
  label: string; // the declared name, or MongoDB's default name for the key
};

export type CollectionIndexReport = {
  collection: string;
  missing: DeclaredIndex[];
  // Same keys as a declared index but different options (unique, sparse, partial filter, TTL).
  conflicting: { declared: DeclaredIndex; existing: string; differences: string[] }[];
  // Indexes no schema declares. Reported only: never dropped here.
  extra: string[];
};

const defaultName = (key: IndexKey) =>
  Object.entries(key)
    .map(([field, direction]) => `${field}_${String(direction)}`)
    .join("_");

const isTextIndex = (key: IndexKey) => Object.values(key).includes("text");

// Mongoose writes a TTL as `expires` (seconds); MongoDB stores expireAfterSeconds.
const ttlOf = (options: Record<string, unknown>) =>
  typeof options.expireAfterSeconds === "number"
    ? options.expireAfterSeconds
    : typeof options.expires === "number"
      ? options.expires
      : undefined;

export const declaredIndexes = (models: IndexedModel[]): DeclaredIndex[] =>
  models.flatMap((model) =>
    model.schema.indexes().map(([key, options]) => ({
      collection: model.collection.collectionName,
      key: key as IndexKey,
      options: options as Record<string, unknown>,
      label: typeof options.name === "string" ? options.name : defaultName(key as IndexKey),
    }))
  );

// A text index is stored as { _fts: "text", _ftsx: 1 } with its fields as weights.
const sameKeys = (declared: DeclaredIndex, existing: ExistingIndex) => {
  if (isTextIndex(declared.key)) {
    if (existing.key._fts !== "text") return false;
    const fields = Object.entries(declared.key)
      .filter(([, kind]) => kind === "text")
      .map(([field]) => field)
      .sort();
    return JSON.stringify(Object.keys(existing.weights ?? {}).sort()) === JSON.stringify(fields);
  }
  return JSON.stringify(existing.key) === JSON.stringify(declared.key);
};

const optionDifferences = (declared: DeclaredIndex, existing: ExistingIndex) => {
  const differences: string[] = [];
  if (Boolean(declared.options.unique) !== Boolean(existing.unique)) differences.push("unique");
  if (Boolean(declared.options.sparse) !== Boolean(existing.sparse)) differences.push("sparse");
  if (
    JSON.stringify(declared.options.partialFilterExpression ?? null) !==
    JSON.stringify(existing.partialFilterExpression ?? null)
  ) {
    differences.push("partialFilterExpression");
  }
  if (ttlOf(declared.options) !== existing.expireAfterSeconds)
    differences.push("expireAfterSeconds");
  return differences;
};

const existingIndexes = async (db: Db, collection: string): Promise<ExistingIndex[]> => {
  try {
    return (await db.collection(collection).indexes()) as ExistingIndex[];
  } catch (err) {
    // A collection that doesn't exist yet has no indexes (MongoDB: NamespaceNotFound).
    if ((err as { code?: number }).code === 26) return [];
    throw err;
  }
};

// Read-only: listIndexes on each collection the models use.
export const inspectIndexes = async (
  db: Db,
  models: IndexedModel[]
): Promise<CollectionIndexReport[]> => {
  const declared = declaredIndexes(models);
  const collections = [...new Set(declared.map((index) => index.collection))].sort();
  const reports: CollectionIndexReport[] = [];
  for (const collection of collections) {
    const existing = await existingIndexes(db, collection);
    const wanted = declared.filter((index) => index.collection === collection);
    const report: CollectionIndexReport = { collection, missing: [], conflicting: [], extra: [] };
    for (const index of wanted) {
      const match = existing.find((candidate) => sameKeys(index, candidate));
      if (!match) report.missing.push(index);
      else {
        const differences = optionDifferences(index, match);
        if (differences.length > 0) {
          report.conflicting.push({ declared: index, existing: match.name, differences });
        }
      }
    }
    report.extra = existing
      .filter((index) => index.name !== "_id_" && !wanted.some((w) => sameKeys(w, index)))
      .map((index) => index.name);
    reports.push(report);
  }
  return reports;
};

export const summarize = (reports: CollectionIndexReport[]) => ({
  missing: reports.flatMap((r) => r.missing.map((index) => `${r.collection}.${index.label}`)),
  conflicting: reports.flatMap((r) =>
    r.conflicting.map((c) => `${r.collection}.${c.existing} (${c.differences.join(", ")})`)
  ),
  extra: reports.flatMap((r) => r.extra.map((name) => `${r.collection}.${name}`)),
});

// Creates only the indexes the report lists as missing. Never drops, rebuilds or changes an index:
// conflicting and extra indexes are left exactly as they are.
export const createMissingIndexes = async (db: Db, reports: CollectionIndexReport[]) => {
  const created: string[] = [];
  for (const report of reports) {
    for (const index of report.missing) {
      const { expires: _expires, background: _background, ...options } = index.options;
      const ttl = ttlOf(index.options);
      await db.collection(report.collection).createIndex(index.key as Record<string, 1>, {
        ...options,
        ...(ttl !== undefined && { expireAfterSeconds: ttl }),
      });
      created.push(`${report.collection}.${index.label}`);
    }
  }
  return created;
};

// Arguments of src/scripts/db-indexes.ts. Creating indexes needs two things: --apply, and
// --database=<name> naming the database the connection string points at, so an index is never created
// on the wrong database by a copied command or a mistyped environment file.
export type IndexCommand = { apply: boolean; database: string | undefined };

export const parseIndexCommand = (argv: string[]): IndexCommand => {
  const unknown = argv.filter((arg) => arg !== "--apply" && !arg.startsWith("--database="));
  if (unknown.length > 0) throw new Error(`Unknown argument: ${unknown.join(" ")}`);
  const database = argv.find((arg) => arg.startsWith("--database="))?.slice("--database=".length);
  return { apply: argv.includes("--apply"), database: database || undefined };
};

export const assertApplyAuthorized = (command: IndexCommand, connectedDatabase: string) => {
  if (!command.apply) return;
  if (command.database !== connectedDatabase) {
    throw new Error(
      `--apply needs --database=${connectedDatabase} (the database this connection uses). Nothing was created.`
    );
  }
};
