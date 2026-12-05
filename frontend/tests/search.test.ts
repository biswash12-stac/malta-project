import assert from "node:assert/strict";
import { test } from "node:test";

import { MIN_SEARCH_LENGTH, moveActive, searchState, searchable } from "../lib/search.ts";

const rice = { query: "rice", items: ["Basmati Rice 5 kg", "Beaten Rice Chiura"] };
const none = { items: [], settled: false, failed: false };

test("results are used only for the query that produced them", () => {
  assert.deepEqual(searchState(rice, "rice"), { items: rice.items, settled: true, failed: false });
  assert.deepEqual(searchState(rice, "  rice "), { items: rice.items, settled: true, failed: false });
});

test("results from an older query are never shown or opened (typed on, or the new request failed)", () => {
  assert.deepEqual(searchState(rice, "oil"), none);
  assert.deepEqual(searchState(rice, "ric"), none);
});

test("no query, or nothing fetched yet, gives no results; an answered empty search is settled", () => {
  assert.deepEqual(searchState(rice, "   "), none);
  assert.deepEqual(searchState(null, "oil"), none);
  assert.deepEqual(searchState({ query: "zzz", items: [] }, "zzz"), { items: [], settled: true, failed: false });
});

test("a failed search ends the wait with an error, but only for the query that failed", () => {
  const failed = { query: "oil", items: [], failed: true };
  assert.deepEqual(searchState(failed, "oil"), { items: [], settled: true, failed: true });
  assert.deepEqual(searchState(failed, "oils"), none, "typing on starts a new wait");
});

test("live search starts at two characters, in any script", () => {
  assert.equal(MIN_SEARCH_LENGTH, 2);
  assert.equal(searchable("r"), false);
  assert.equal(searchable("  r  "), false);
  assert.equal(searchable("re"), true);
  assert.equal(searchable(" re "), true);
  assert.equal(searchable("रे"), true);
});

test("arrow keys move through the suggestions and wrap; with none there is nothing to select", () => {
  assert.equal(moveActive(-1, 6, "ArrowDown"), 0, "first press selects the first");
  assert.equal(moveActive(0, 6, "ArrowDown"), 1);
  assert.equal(moveActive(5, 6, "ArrowDown"), 0, "wraps to the top");
  assert.equal(moveActive(-1, 6, "ArrowUp"), 5, "up from the input selects the last");
  assert.equal(moveActive(0, 6, "ArrowUp"), 5, "wraps to the bottom");
  assert.equal(moveActive(3, 6, "Home"), 0);
  assert.equal(moveActive(3, 6, "End"), 5);
  assert.equal(moveActive(-1, 0, "ArrowDown"), -1);
  assert.equal(moveActive(2, 6, "Enter"), 2, "other keys leave it alone");
});
