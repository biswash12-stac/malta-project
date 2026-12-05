/**
 * Read-only backup of the local development database (npm run backup:local).
 * Writes one Extended JSON file per collection (types such as ObjectId and Date kept exactly) and a
 * manifest with counts and SHA-256 checksums, then re-reads every file to check the counts.
 * Refuses any database that isn't on this machine. Never overwrites an earlier backup.
 * Output: <home>/malta-dev-backups/<database>-<timestamp>/, outside the repository, because the
 * backup contains password hashes. Optional first argument: another output folder.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import mongoose from "mongoose";
import { isLoopbackMongoUri } from "../config/local-db.js";

const { MongoClient, BSON } = mongoose.mongo;

const main = async () => {
  const uri = process.env.MONGODB_URI ?? "";
  if (!isLoopbackMongoUri(uri))
    throw new Error("Refusing: MONGODB_URI is not a database on this machine");

  const client = await MongoClient.connect(uri, { serverSelectionTimeoutMS: 5000 });
  try {
    const db = client.db();
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const outDir =
      process.argv[2] ?? path.join(homedir(), "malta-dev-backups", `${db.databaseName}-${stamp}`);
    if (existsSync(outDir)) throw new Error(`Refusing to overwrite ${outDir}`);
    mkdirSync(outDir, { recursive: true });

    const collections: Record<string, { count: number; file: string; sha256: string }> = {};
    for (const { name } of await db.listCollections().toArray()) {
      const docs = await db.collection(name).find({}).toArray();
      const indexes = await db.collection(name).indexes();
      const file = `${name}.json`;
      writeFileSync(
        path.join(outDir, file),
        BSON.EJSON.stringify({ indexes, docs }, { relaxed: false })
      );
      const sha256 = createHash("sha256")
        .update(readFileSync(path.join(outDir, file)))
        .digest("hex");
      collections[name] = { count: docs.length, file, sha256 };
    }
    const manifest = {
      database: db.databaseName,
      createdAt: new Date().toISOString(),
      collections,
    };
    writeFileSync(path.join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2));

    for (const [name, entry] of Object.entries(collections)) {
      const back = BSON.EJSON.parse(readFileSync(path.join(outDir, entry.file), "utf8"), {
        relaxed: false,
      });
      if (back.docs.length !== entry.count) throw new Error(`Backup check failed for ${name}`);
    }
    const counts = Object.entries(collections).map(([name, { count }]) => `${name} ${count}`);
    console.log(`Backed up ${db.databaseName} to ${outDir}: ${counts.join(", ")}`);
  } finally {
    await client.close();
  }
};

main().catch((err: unknown) => {
  console.error((err as Error).message);
  process.exit(1);
});
