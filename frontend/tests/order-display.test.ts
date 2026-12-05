import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import ts from "typescript";

import { maltaDayRange, nextStatuses, orderArchiveBlock } from "../lib/order-display.ts";

// The backend's own rule, read (never changed) and compiled in memory, so the frontend copy can't
// drift from it. The backend package is CommonJS, so its ESM-syntax source can't be imported as is.
// order.status.ts has no imports.
type StatusModule = { ORDER_STATUSES: readonly string[]; canTransition: (from: string, to: string) => boolean };
const loadBackendStatusRules = (): StatusModule => {
  const path = fileURLToPath(new URL("../../backend/src/modules/orders/order.status.ts", import.meta.url));
  const { outputText } = ts.transpileModule(readFileSync(path, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  });
  const commonJsModule = { exports: {} as StatusModule };
  new Function("module", "exports", outputText)(commonJsModule, commonJsModule.exports);
  return commonJsModule.exports;
};
const { ORDER_STATUSES, canTransition } = loadBackendStatusRules();

test("the admin status choices match the backend's allowed transitions exactly", () => {
  for (const from of ORDER_STATUSES) {
    for (const to of ORDER_STATUSES) {
      assert.equal(
        nextStatuses(from as Parameters<typeof nextStatuses>[0]).includes(to as never),
        canTransition(from, to),
        `${from} → ${to}`
      );
    }
  }
});

test("a Malta calendar day becomes an ISO range with Malta's offset (winter +01:00, summer +02:00)", () => {
  assert.deepEqual(maltaDayRange("2026-11-18"), {
    from: "2026-11-18T00:00:00.000+01:00",
    to: "2026-11-18T23:59:59.999+01:00",
  });
  assert.deepEqual(maltaDayRange("2026-07-01"), {
    from: "2026-07-01T00:00:00.000+02:00",
    to: "2026-07-01T23:59:59.999+02:00",
  });
  assert.equal(maltaDayRange("not-a-date"), null);
});

// The backend's archive rule (order.service.ts → archiveOrder): only a cancelled order that isn't paid.
test("only a cancelled, unpaid, not yet archived order can be archived", () => {
  assert.equal(orderArchiveBlock({ status: "cancelled", paymentStatus: "pending", deletedAt: null }), null);
  assert.equal(orderArchiveBlock({ status: "cancelled", paymentStatus: "failed" }), null, "older orders have no deletedAt field");
  for (const status of ["pending", "confirmed", "packed", "out_for_delivery"] as const) {
    assert.match(orderArchiveBlock({ status, paymentStatus: "pending", deletedAt: null }) ?? "", /only cancelled orders/i, status);
  }
  assert.match(orderArchiveBlock({ status: "delivered", paymentStatus: "paid", deletedAt: null }) ?? "", /sales records/i);
  assert.match(orderArchiveBlock({ status: "cancelled", paymentStatus: "paid", deletedAt: null }) ?? "", /paid/i);
  assert.match(orderArchiveBlock({ status: "cancelled", paymentStatus: "pending", deletedAt: "2026-12-01T10:00:00.000Z" }) ?? "", /already archived/i);
});
