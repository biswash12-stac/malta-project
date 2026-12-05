import assert from "node:assert/strict";
import { test } from "node:test";

import { customRangeProblem, maltaToday, presetRange } from "../lib/analytics-range.ts";

test("today is Malta's calendar day, not the computer's", () => {
  assert.equal(maltaToday(new Date("2026-01-31T23:30:00Z")), "2026-02-01", "winter: UTC+1");
  assert.equal(maltaToday(new Date("2026-06-30T22:30:00Z")), "2026-07-01", "summer: UTC+2");
  assert.equal(maltaToday(new Date("2026-06-30T21:59:00Z")), "2026-06-30");
});

test("presets cover whole Malta days up to today", () => {
  const today = "2026-03-17";
  assert.deepEqual(presetRange("this-month", today), { from: "2026-03-01", to: "2026-03-17" });
  assert.deepEqual(presetRange("last-month", today), { from: "2026-02-01", to: "2026-02-28" });
  assert.deepEqual(presetRange("last-3-months", today), { from: "2026-01-01", to: "2026-03-17" });
  assert.deepEqual(presetRange("this-year", today), { from: "2026-01-01", to: "2026-03-17" });
});

test("presets across a year boundary and in a leap year", () => {
  assert.deepEqual(presetRange("last-month", "2026-01-05"), { from: "2025-12-01", to: "2025-12-31" });
  assert.deepEqual(presetRange("last-3-months", "2026-02-10"), { from: "2025-12-01", to: "2026-02-10" });
  assert.deepEqual(presetRange("last-month", "2028-03-02"), { from: "2028-02-01", to: "2028-02-29" });
});

test("a custom range must be real dates, in order, and at most two years", () => {
  assert.equal(customRangeProblem("2026-03-01", "2026-03-31"), null);
  assert.equal(customRangeProblem("2026-03-01", "2026-03-01"), null, "a single day");
  assert.match(customRangeProblem("", "2026-03-31") ?? "", /choose/i);
  assert.match(customRangeProblem("2026-03-31", "2026-03-01") ?? "", /before/i);
  assert.match(customRangeProblem("2024-01-01", "2026-03-31") ?? "", /two years/i);
});
