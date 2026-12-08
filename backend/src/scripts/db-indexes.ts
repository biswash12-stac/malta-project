/**
 * Checks the database's indexes against the schemas, and creates missing ones only when told to.
 *
 *   Report only (read-only, the default):
 *     npx tsx --env-file=<env file> src/scripts/db-indexes.ts
 *   Create the missing indexes (never drops or changes one):
 *     npx tsx --env-file=<env file> src/scripts/db-indexes.ts --apply --database=<database name>
 *
 * Exit codes: 0 ready; 2 missing indexes; 3 indexes whose options differ (a person decides); 1 error.
 * Production startup refuses to run with missing or different indexes (config/db.ts), so this is the
 * deliberate step before a deployment that adds an index (architecture.md §8).
 */
import mongoose from "mongoose";
import { connectionOptions } from "../config/db.js";
import { env } from "../config/env.js";
import {
  assertApplyAuthorized,
  createMissingIndexes,
  inspectIndexes,
  parseIndexCommand,
  summarize,
  type IndexedModel,
} from "../config/indexes.js";
import { logger } from "../utils/logger.js";
// Every model, so every collection's indexes are checked.
import "../modules/users/user.model.js";
import "../modules/auth/refresh-session.model.js";
import "../modules/categories/category.model.js";
import "../modules/products/product.model.js";
import "../modules/products/stock-adjustment.model.js";
import "../modules/orders/order.model.js";
import "../modules/orders/idempotency-key.model.js";
import "../modules/notifications/notification.model.js";
import "../modules/uploads/upload-ticket.model.js";

const run = async () => {
  const command = parseIndexCommand(process.argv.slice(2));
  // Production options in every environment: autoIndex and autoCreate off, so checking never builds.
  await mongoose.connect(env.MONGODB_URI, connectionOptions("production"));
  const db = mongoose.connection.db!;
  logger.info(
    `Checking indexes of database "${db.databaseName}"${command.apply ? " (apply)" : " (report only)"}`
  );
  assertApplyAuthorized(command, db.databaseName);

  const models = Object.values(mongoose.models) as IndexedModel[];
  const reports = await inspectIndexes(db, models);
  const { missing, conflicting, extra } = summarize(reports);
  logger.info(`Missing: ${missing.join(", ") || "none"}`);
  logger.info(`Different options (not changed): ${conflicting.join(", ") || "none"}`);
  logger.info(`Not declared by any schema (never dropped): ${extra.join(", ") || "none"}`);

  if (command.apply && missing.length > 0) {
    const created = await createMissingIndexes(db, reports);
    logger.info(`Created: ${created.join(", ")}`);
    const after = summarize(await inspectIndexes(db, models));
    if (after.missing.length > 0) throw new Error(`Still missing: ${after.missing.join(", ")}`);
    return conflicting.length > 0 ? 3 : 0;
  }
  if (conflicting.length > 0) return 3;
  return missing.length > 0 ? 2 : 0;
};

run()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((err: unknown) => {
    logger.error(err instanceof Error ? err.message : String(err));
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
