import assert from "node:assert/strict";
import { test } from "node:test";

import { deliveryPreview, FREE_DELIVERY_FROM, MINIMUM_ORDER } from "../lib/delivery.ts";

test("the rules match the backend: €20 minimum, €5 below €30, free from €30", () => {
  assert.equal(MINIMUM_ORDER, 2000);
  assert.equal(FREE_DELIVERY_FROM, 3000);

  assert.deepEqual(deliveryPreview(1999), { fee: 500, total: 2499, meetsMinimum: false, shortOfMinimum: 1, shortOfFreeDelivery: 1001 });
  assert.deepEqual(deliveryPreview(2000), { fee: 500, total: 2500, meetsMinimum: true, shortOfMinimum: 0, shortOfFreeDelivery: 1000 });
  assert.deepEqual(deliveryPreview(2999), { fee: 500, total: 3499, meetsMinimum: true, shortOfMinimum: 0, shortOfFreeDelivery: 1 });
  assert.deepEqual(deliveryPreview(3000), { fee: 0, total: 3000, meetsMinimum: true, shortOfMinimum: 0, shortOfFreeDelivery: 0 });
  assert.deepEqual(deliveryPreview(0), { fee: 500, total: 500, meetsMinimum: false, shortOfMinimum: 2000, shortOfFreeDelivery: 3000 });
});
