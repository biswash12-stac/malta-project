import mongoose from "mongoose";
import { env } from "./env.js";
import { inspectIndexes, summarize, type IndexedModel } from "./indexes.js";
import { logger } from "../utils/logger.js";

const redactMongoUri = (s: string): string =>
  s.replace(/mongodb(\+srv)?:\/\/[^@\s]+@/gi, "mongodb://***@");

// Production never creates collections or indexes by itself: an index build on a large collection, or
// a unique index that fails on existing data, must be a deliberate step (src/scripts/db-indexes.ts),
// not a side effect of starting the server. Development and tests keep building them.
export const connectionOptions = (nodeEnv: string) => {
  const production = nodeEnv === "production";
  return {
    serverSelectionTimeoutMS: 5000,
    maxPoolSize: 10,
    bufferCommands: false,
    autoIndex: !production,
    autoCreate: !production,
  };
};

export const connectDB = async (): Promise<void> => {
  mongoose.set("strictQuery", true);

  mongoose.connection.on("connected", () => logger.info("MongoDB connected"));
  mongoose.connection.on("disconnected", () => logger.warn("MongoDB disconnected"));
  mongoose.connection.on("error", (err) => {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(`MongoDB error: ${redactMongoUri(msg)}`);
  });

  try {
    await mongoose.connect(env.MONGODB_URI, connectionOptions(env.NODE_ENV));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(`MongoDB initial connection failed: ${redactMongoUri(msg)}`);
    process.exit(1);
  }

  const models = Object.values(mongoose.models);

  if (env.NODE_ENV === "production") {
    // Check only (listIndexes). Without its unique indexes the app would accept duplicate emails and
    // slugs without any warning, so a missing or mismatched index stops startup instead.
    try {
      const { missing, conflicting, extra } = summarize(
        await inspectIndexes(mongoose.connection.db!, models as IndexedModel[])
      );
      if (extra.length > 0)
        logger.warn(`Indexes no schema declares (left as they are): ${extra.join(", ")}`);
      if (missing.length > 0 || conflicting.length > 0) {
        logger.error(
          `Database indexes are not ready. Missing: ${missing.join(", ") || "none"}. ` +
            `Different options: ${conflicting.join(", ") || "none"}. ` +
            "Run src/scripts/db-indexes.ts (architecture.md §8); the server won't start without them."
        );
        process.exit(1);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      logger.error(`Could not check database indexes: ${redactMongoUri(msg)}`);
      process.exit(1);
    }
    return;
  }

  // Development and tests: Mongoose builds indexes in the background and hides failures. Without a
  // unique index, duplicate emails and slugs would be accepted without any warning, so never run without them.
  try {
    await Promise.all(models.map((model) => model.init()));
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    logger.error(`Could not build database indexes: ${redactMongoUri(msg)}`);
    process.exit(1);
  }
};
