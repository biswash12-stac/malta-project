import assert from "node:assert/strict";
import { test } from "node:test";

import { ApiError } from "../lib/api/client.ts";
import {
  changeWindowText,
  deliveryChange,
  draftFromOrder,
  draftSubtotal,
  itemsChange,
  minutesLeft,
  orderChangeErrorMessage,
  progressSteps,
} from "../lib/order-edit.ts";

const items = [
  { productId: "a", nameSnapshot: "Rice", unitSnapshot: "1 kg", priceSnapshot: 1000, qty: 2 },
  { productId: "b", nameSnapshot: "Dal", unitSnapshot: "1 kg", priceSnapshot: 250, qty: 1 },
];

test("an unchanged draft sends nothing; a changed one sends the full new list without removed items", () => {
  const draft = draftFromOrder(items);
  assert.deepEqual(draft, { a: 2, b: 1 });
  assert.equal(itemsChange(items, draft), null);
  assert.deepEqual(itemsChange(items, { a: 3, b: 1 }), [
    { productId: "a", qty: 3 },
    { productId: "b", qty: 1 },
  ]);
  assert.deepEqual(itemsChange(items, { a: 2, b: 0 }), [{ productId: "a", qty: 2 }], "0 means removed");
  assert.deepEqual(itemsChange(items, { a: 0, b: 0 }), [], "everything removed: empty list (the page offers cancel)");
});

test("the preview subtotal uses the prices charged at checkout", () => {
  assert.equal(draftSubtotal(items, { a: 2, b: 1 }), 2250);
  assert.equal(draftSubtotal(items, { a: 3, b: 0 }), 3000);
});

test("only changed, trimmed delivery fields are sent", () => {
  const current = { phone: "79123456", address: "12 Triq il-Kbira", locality: "Birkirkara" };
  assert.equal(deliveryChange(current, { ...current, address: "  12 Triq il-Kbira " }), null);
  assert.deepEqual(deliveryChange(current, { ...current, locality: " Mosta " }), { locality: "Mosta" });
  assert.deepEqual(deliveryChange(current, { phone: "99123456", address: "3 Triq San Pawl", locality: "Birkirkara" }), {
    phone: "99123456",
    address: "3 Triq San Pawl",
  });
});

test("minutes left round up and end at the deadline", () => {
  const now = Date.parse("2026-11-22T10:00:00Z");
  assert.equal(minutesLeft(null, now), null);
  assert.equal(minutesLeft("2026-11-22T10:30:00Z", now), 30);
  assert.equal(minutesLeft("2026-11-22T10:00:20Z", now), 1, "20 seconds still counts as a minute");
  assert.equal(minutesLeft("2026-11-22T09:59:59Z", now), null, "past the deadline");
  assert.equal(changeWindowText(1), "1 minute left");
  assert.equal(changeWindowText(45), "45 minutes left");
});

test("each backend refusal gets a clear message", () => {
  const expired = new ApiError(409, "ORDER_NOT_EDITABLE", "x", { reason: "expired" });
  const confirmed = new ApiError(409, "ORDER_NOT_EDITABLE", "x", { reason: "status", status: "confirmed" });
  assert.match(orderChangeErrorMessage(expired), /60 minutes/);
  assert.match(orderChangeErrorMessage(confirmed), /confirmed/i);
  assert.match(orderChangeErrorMessage(new ApiError(409, "ITEMS_UNAVAILABLE", "x", { items: [] })), /stock/i);
  assert.match(orderChangeErrorMessage(new ApiError(400, "MINIMUM_ORDER_NOT_MET", "x", { minimum: 2000, subtotal: 900 })), /€20\.00/);
  assert.match(orderChangeErrorMessage(new ApiError(0, "NETWORK_ERROR", "Network error")), /connection|try again|network/i);
});

const at = (s: string) => `2026-11-22T${s}:00Z`;

test("progress follows the backend's path: done, current and upcoming", () => {
  const steps = progressSteps("packed", [
    { status: "pending", at: at("10:00") },
    { status: "confirmed", at: at("10:20") },
    { status: "packed", at: at("11:00") },
  ]);
  assert.deepEqual(steps.map((s) => [s.status, s.state]), [
    ["pending", "done"],
    ["confirmed", "done"],
    ["packed", "current"],
    ["out_for_delivery", "upcoming"],
    ["delivered", "upcoming"],
  ]);
  assert.equal(steps[2].at, at("11:00"));
  assert.equal(steps[3].at, null);
});

test("a delivered order is complete, and a cancelled one shows what was reached, then Cancelled", () => {
  const delivered = progressSteps("delivered", [{ status: "pending", at: at("10:00") }]);
  assert.equal(delivered.at(-1)?.state, "current");
  assert.ok(delivered.slice(0, -1).every((s) => s.state === "done"));

  const cancelled = progressSteps("cancelled", [
    { status: "pending", at: at("10:00") },
    { status: "confirmed", at: at("10:10") },
    { status: "cancelled", at: at("10:30") },
  ]);
  assert.deepEqual(cancelled.map((s) => [s.status, s.state]), [
    ["pending", "done"],
    ["confirmed", "done"],
    ["cancelled", "cancelled"],
  ]);
});
