import assert from "node:assert/strict";
import { test } from "node:test";

import {
  applyCurrentPrices,
  buildDeliveryNote,
  buildPlaceOrderInput,
  isPricesChanged,
  pricesChangedMessage,
  createIdempotencyKeys,
  itemsUnavailableMessage,
  NOTE_MAX_LENGTH,
} from "../lib/checkout.ts";

test("ITEMS_UNAVAILABLE: name the fix when lines are flagged, ask to retry when none are", () => {
  assert.equal(
    itemsUnavailableMessage([{ productId: "p1", available: 2 }]),
    "Some items aren't available in the quantity you chose. Update your cart to continue.",
  );
  // The backend's race path (two buyers, last units) answers with an empty list: nothing to fix in
  // the cart, so the message must not tell the customer to update it.
  assert.equal(
    itemsUnavailableMessage([]),
    "Stock changed while your order was being placed. Nothing was ordered; please try again.",
  );
});

const ID_A = "6afddea4218322266533c477";
const ID_B = "6afddea4218322266533c478";
const cart = [
  {
    id: ID_A,
    slug: "a",
    name: "A",
    unit: "1 kg",
    price: 450,
    image: "",
    quantity: 2,
  },
  {
    id: ID_B,
    slug: "b",
    name: "B",
    unit: "1",
    price: 99,
    image: "",
    quantity: 1,
  },
];

test("the note combines the preferred time and the instructions without losing either", () => {
  assert.equal(
    buildDeliveryNote({ time: "after 6pm", instructions: "Ring twice" }),
    "Preferred time: after 6pm\nRing twice",
  );
  assert.equal(
    buildDeliveryNote({ time: "  after 6pm ", instructions: "" }),
    "Preferred time: after 6pm",
  );
  assert.equal(
    buildDeliveryNote({ time: "", instructions: "  Leave at the door " }),
    "Leave at the door",
  );
  assert.equal(buildDeliveryNote({ time: " ", instructions: " " }), undefined);
});

test("the note's length limit is the backend's 500 characters", () => {
  assert.equal(NOTE_MAX_LENGTH, 500);
  const long = buildDeliveryNote({
    time: "x".repeat(300),
    instructions: "y".repeat(300),
  });
  assert.ok(
    long !== undefined && long.length > NOTE_MAX_LENGTH,
    "callers check the length; nothing is cut silently",
  );
});

test("the order body has productId, qty and the shown unit price per item, and the strict delivery fields", () => {
  const input = buildPlaceOrderInput(cart, {
    name: " Anna Borg ",
    phone: " 7912 3456 ",
    address: " 12, Triq il-Kbira ",
    locality: " Birkirkara ",
    time: "after 6pm",
    instructions: "",
  });
  assert.deepEqual(input, {
    items: [
      { productId: ID_A, qty: 2, price: 450 },
      { productId: ID_B, qty: 1, price: 99 },
    ],
    delivery: {
      name: "Anna Borg",
      phone: "7912 3456",
      address: "12, Triq il-Kbira",
      locality: "Birkirkara",
      note: "Preferred time: after 6pm",
    },
  });
  // Only the shown unit price, which the backend compares and never charges (R-09). No totals, fees,
  // email or payment fields: the backend prices the order and rejects extras.
  assert.ok(!JSON.stringify(input).match(/total|email|payment|fee|snapshot/i));
});

test("without a note, the note field is left out", () => {
  const input = buildPlaceOrderInput(cart, {
    name: "A",
    phone: "79123456",
    address: "x",
    locality: "y",
    time: "",
    instructions: "",
  });
  assert.ok(!("note" in input.delivery));
});

test("one Idempotency-Key per checkout, kept through edits until an order is placed", () => {
  let n = 0;
  const keys = createIdempotencyKeys(() => `key-${++n}`);

  const first = keys.current();
  assert.equal(keys.current(), first, "a retry reuses the key");
  // Edits keep the key too: if an earlier attempt did succeed (its response lost), the backend then
  // returns that order, or refuses the changed one (422), instead of placing a second order. Even a
  // cosmetic edit such as "7912 3456" → "79123456" must not get a new key.
  assert.equal(keys.current(), first);

  keys.reset();
  assert.notEqual(
    keys.current(),
    first,
    "after a placed order, the next checkout gets a fresh key",
  );
});

// --- R-09: prices changed since the cart was filled ------------------------------------------------

const pricesChanged = {
  items: [{ productId: ID_A, shownPrice: 450, currentPrice: 500 }],
  subtotal: 1099,
  deliveryFee: 500,
  total: 1599,
};

test("PRICES_CHANGED details are recognised only in the backend's shape", () => {
  assert.equal(isPricesChanged(pricesChanged), true);
  assert.equal(
    isPricesChanged({ items: [{ productId: ID_A, available: 0 }] }),
    false,
  );
  assert.equal(
    isPricesChanged({ items: [], subtotal: 1, deliveryFee: 0 }),
    false,
  );
  assert.equal(isPricesChanged(null), false);
});

test("the cart takes the current prices of the changed lines and keeps everything else", () => {
  const updated = applyCurrentPrices(cart, pricesChanged.items);
  assert.deepEqual(updated, [{ ...cart[0], price: 500 }, cart[1]]);
  assert.deepEqual(cart[0].price, 450, "the original cart isn't modified");
  assert.deepEqual(
    buildPlaceOrderInput(updated, {
      name: "A",
      phone: "79123456",
      address: "1 St",
      locality: "Valletta",
      time: "",
      instructions: "",
    }).items[0],
    { productId: ID_A, qty: 2, price: 500 },
    "the confirmed attempt sends the new price",
  );
});

test("the message names each change and the new total, and asks for confirmation", () => {
  // Above the minimum, so Place Order stays available to confirm with.
  const message = pricesChangedMessage(
    { ...pricesChanged, subtotal: 2599, total: 2599 },
    cart,
  );
  assert.match(message, /A: €4\.50 → €5\.00/);
  assert.match(message, /€25\.99/);
  assert.match(message, /Place Order again to confirm/);
});

test("when the new prices fall below the minimum, the message asks for more items, not a resubmit", () => {
  const message = pricesChangedMessage(
    {
      items: [{ productId: ID_A, shownPrice: 1100, currentPrice: 900 }],
      subtotal: 1800,
      deliveryFee: 500,
      total: 2300,
    },
    cart,
  );
  assert.match(message, /below the €20\.00 minimum/);
  assert.doesNotMatch(message, /Place Order again/);
});
