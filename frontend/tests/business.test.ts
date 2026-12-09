import assert from "node:assert/strict";
import { test } from "node:test";

import { BUSINESS, contactLines, orToBeAdded, type BusinessDetails } from "../lib/business.ts";

const empty: BusinessDetails = { name: "", address: "", email: "", phone: "", vatNumber: "" };

test("business details show the client's real information", () => {
  assert.deepEqual(contactLines(BUSINESS), [
    { label: 'Business', value: BUSINESS.name },
    { label: 'Address', value: 'Triq it-truisti, San Pawl il-Bahar' },
    { label: 'Email', value: 'gorakshyahamal@gmail.com' },
    { label: 'Phone', value: '+356 79635699' },
    { label: 'VAT number', value: 'MT18570125' }
  ]);
});
test("contactLines skips every empty field", () => {
  assert.deepEqual(contactLines(empty), []);
});

test("contactLines shows only the filled fields, in a fixed order", () => {
  assert.deepEqual(contactLines({ ...empty, email: "shop@example.com" }), [{ label: "Email", value: "shop@example.com" }]);
  assert.deepEqual(
    contactLines({ ...empty, phone: "+356 2000 0000", address: "1 Main Street, Valletta" }).map((l) => l.label),
    ["Address", "Phone"]
  );
});

test("contactLines treats whitespace-only values as empty", () => {
  assert.deepEqual(contactLines({ ...empty, phone: "   " }), []);
});

test("orToBeAdded marks a missing value instead of inventing one", () => {
  assert.equal(orToBeAdded(""), "to be added");
  assert.equal(orToBeAdded("  "), "to be added");
  assert.equal(orToBeAdded("Shop Ltd"), "Shop Ltd");
});
