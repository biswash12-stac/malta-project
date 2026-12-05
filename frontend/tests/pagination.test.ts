import assert from "node:assert/strict";
import { test } from "node:test";

import { collectAllPages, pageWindow } from "../lib/pagination.ts";

// A fake paginated endpoint: `total` items in pages of `limit`, recording the pages asked for.
const fakeEndpoint = (total: number, limit: number) => {
  const asked: number[] = [];
  const fetchPage = async (page: number) => {
    asked.push(page);
    const start = (page - 1) * limit;
    const items = Array.from({ length: Math.max(0, Math.min(limit, total - start)) }, (_, i) => `item-${start + i + 1}`);
    return { items, pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
  };
  return { fetchPage, asked };
};

test("collectAllPages reads every page in order (more than one page of categories)", async () => {
  const { fetchPage, asked } = fakeEndpoint(120, 50);
  const items = await collectAllPages(fetchPage);
  assert.equal(items.length, 120);
  assert.equal(items[0], "item-1");
  assert.equal(items[119], "item-120");
  assert.deepEqual(asked, [1, 2, 3]);
});

test("collectAllPages makes one request for a single page, and none past an empty result", async () => {
  const one = fakeEndpoint(14, 50);
  assert.equal((await collectAllPages(one.fetchPage)).length, 14);
  assert.deepEqual(one.asked, [1]);
  const none = fakeEndpoint(0, 50);
  assert.deepEqual(await collectAllPages(none.fetchPage), []);
  assert.deepEqual(none.asked, [1]);
});

test("past the page cap, collectAllPages fails loudly after one request, never returning a shortened list", async () => {
  const { fetchPage, asked } = fakeEndpoint(10_000, 50);
  await assert.rejects(collectAllPages(fetchPage, 3), /more than 3 pages/);
  assert.deepEqual(asked, [1], "it stops before fetching pages it would have to throw away");
});

test("exactly at the page cap, every item is returned", async () => {
  const { fetchPage, asked } = fakeEndpoint(150, 50);
  assert.equal((await collectAllPages(fetchPage, 3)).length, 150);
  assert.deepEqual(asked, [1, 2, 3]);
});

test("a list that changes while it's being read fails instead of giving duplicates or gaps", async () => {
  // Another admin adds a category between page 1 and page 2: the total moves.
  const grew = async (page: number) => ({
    items: page === 1 ? ["a", "b"] : ["b", "c"],
    pagination: { page, limit: 2, total: page === 1 ? 4 : 5, totalPages: page === 1 ? 2 : 3 },
  });
  await assert.rejects(collectAllPages(grew), /changed while/);
  // A rename moves an item across the page edge: same total, but an item comes back twice.
  const renamed = async (page: number) => ({
    items: page === 1 ? [{ _id: "1" }, { _id: "2" }] : [{ _id: "2" }, { _id: "4" }],
    pagination: { page, limit: 2, total: 4, totalPages: 2 },
  });
  await assert.rejects(collectAllPages(renamed, 20, (c) => c._id), /changed while/);
  // An unchanged list with keys passes.
  const steady = async (page: number) => ({
    items: page === 1 ? [{ _id: "1" }, { _id: "2" }] : [{ _id: "3" }],
    pagination: { page, limit: 2, total: 3, totalPages: 2 },
  });
  assert.deepEqual((await collectAllPages(steady, 20, (c) => c._id)).map((c) => c._id), ["1", "2", "3"]);
});

test("collectAllPages passes a failed page on instead of returning a partial list", async () => {
  const fetchPage = async (page: number) => {
    if (page === 2) throw new Error("network");
    return { items: ["a"], pagination: { page, limit: 1, total: 3, totalPages: 3 } };
  };
  await assert.rejects(collectAllPages(fetchPage), /network/);
});

test("short lists show every page", () => {
  assert.deepEqual(pageWindow(1, 1), [1]);
  assert.deepEqual(pageWindow(3, 5), [1, 2, 3, 4, 5]);
  assert.deepEqual(pageWindow(7, 7), [1, 2, 3, 4, 5, 6, 7]);
});

test("long lists keep the first and last page and the current page's neighbours, never more than 7 items", () => {
  assert.deepEqual(pageWindow(1, 13), [1, 2, 3, 4, 5, "gap", 13]);
  assert.deepEqual(pageWindow(4, 13), [1, 2, 3, 4, 5, "gap", 13]);
  assert.deepEqual(pageWindow(5, 13), [1, "gap", 4, 5, 6, "gap", 13]);
  assert.deepEqual(pageWindow(9, 13), [1, "gap", 8, 9, 10, "gap", 13]);
  assert.deepEqual(pageWindow(10, 13), [1, "gap", 9, 10, 11, 12, 13]);
  assert.deepEqual(pageWindow(13, 13), [1, "gap", 9, 10, 11, 12, 13]);
  assert.deepEqual(pageWindow(2, 8), [1, 2, 3, 4, 5, "gap", 8]);
});

test("out-of-range input is clamped, and no pages means an empty list", () => {
  assert.deepEqual(pageWindow(20, 13), [1, "gap", 9, 10, 11, 12, 13]);
  assert.deepEqual(pageWindow(0, 13), [1, 2, 3, 4, 5, "gap", 13]);
  assert.deepEqual(pageWindow(1, 0), []);
});
