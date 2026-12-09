/**
 * Imports the client's price list (seed data/ASHOK.ods) into the local development database:
 *   npm run import:local-client              (import)
 *   npm run import:local-client -- --dry-run (plan only, writes nothing)
 * Optional: a path to another .ods file as the first argument.
 *
 * Local only: refuses unless LOCAL_DB_ONLY=true (backend/.env.development.local) and never in
 * production. Insert-only and safe to re-run. Stops before writing anything if a row can't be placed
 * in a category or has an unreadable price, so nothing is guessed. Stock is a development placeholder
 * (see ashok-plan.ts). The spreadsheet's shop and contact rows are skipped and never printed.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { connectDB } from "../config/db.js";
import { env } from "../config/env.js";
import { logger } from "../utils/logger.js";
import { planImport } from "./client-catalog/ashok-plan.js";
import { importClientCatalog } from "./client-catalog/import.js";
import { readOdsRows } from "./client-catalog/ods.js";

const main = async () => {
  if (env.isProduction || !env.LOCAL_DB_ONLY) {
    throw new Error("Refusing: the client catalogue import runs only with LOCAL_DB_ONLY=true");
  }
  const args = process.argv.slice(2);
  const dryRun = args.includes("--dry-run");
  const file =
    args.find((a) => !a.startsWith("--")) ?? path.resolve("..", "seed data", "ASHOK.ods");
  const plan = planImport(readOdsRows(readFileSync(file)));

  const report = {
    eligible: plan.eligible.length,
    eligibleAlcoholHidden: plan.eligible.filter((p) => p.alcohol).length,
    unitsToClarify: plan.eligible
      .filter((p) => p.unitFlagged)
      .map((p) => `row ${p.row}: ${p.nameEn}`),
    skippedNoPrice: plan.skippedNoPrice.map((s) => `row ${s.row}: ${s.name}`),
    skippedNoName: plan.skippedNoName.map((s) => `row ${s.row}`),
    excludedTobacco: plan.excludedTobacco.map((s) => `row ${s.row}: ${s.name}`),
    duplicatesInSheet: plan.duplicatesInSheet.map(
      (d) => `row ${d.row}: ${d.name} (same as row ${d.sameAsRow})`
    ),
    invalidPrice: plan.invalidPrice.map((s) => `row ${s.row}: ${s.name}`),
    unmapped: plan.unmapped.map((s) => `row ${s.row}: ${s.name}`),
    headerRows: plan.headerRows,
    footerRowsSkipped: plan.footerRows,
    perCategory: Object.fromEntries(
      [...new Set(plan.eligible.map((p) => p.category))]
        .sort()
        .map((c) => [c, plan.eligible.filter((p) => p.category === c).length])
    ),
  };
  console.log(JSON.stringify({ plan: report }, null, 2));

  if (plan.unmapped.length || plan.invalidPrice.length) {
    throw new Error("Stopped before writing: some rows have no category or an unreadable price");
  }
  if (dryRun) return;

  await connectDB();
  try {
    const summary = await importClientCatalog(plan);
    console.log(JSON.stringify({ import: summary }, null, 2));
    if (summary.failed.length) process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

main().catch((err: unknown) => {
  logger.error({ msg: "Client catalogue import failed", err: String(err) });
  process.exit(1);
});
