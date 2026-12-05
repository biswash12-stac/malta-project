import type { Paginated } from "@/types/api";

// Every item of a paginated list endpoint (the API caps a page at 50). Pages are read one after
// another. Callers never get a silently wrong list; the call rejects when:
// - a page fails;
// - the list has more than `maxPages` pages (a guard against a runaway loop: 20 × 50 = 1000 items);
// - the list changed while it was read (offset pages shift): the total moved, or, when `keyOf` is
//   given, an item came back twice (a rename across a page edge, which also means one was skipped).
// Reloading the page reads it again.
export const collectAllPages = async <T>(
  fetchPage: (page: number) => Promise<Paginated<T>>,
  maxPages = 20,
  keyOf?: (item: T) => string
): Promise<T[]> => {
  const changed = () => new Error("The list changed while it was being read; reload to see it.");
  const first = await fetchPage(1);
  const { total, totalPages: last } = first.pagination;
  if (last > maxPages) {
    throw new Error(`The list has more than ${maxPages} pages; refusing to show only part of it.`);
  }
  const items = [...first.items];
  for (let page = 2; page <= last; page++) {
    const next = await fetchPage(page);
    if (next.pagination.total !== total) throw changed();
    items.push(...next.items);
  }
  if (keyOf && new Set(items.map(keyOf)).size !== items.length) throw changed();
  return items;
};

// Which page buttons to show: every page for short lists; otherwise the first and last page, the
// current page and its neighbours, with "gap" where pages are skipped. Always 7 items or fewer, so
// the pager fits on one line on a phone and doesn't change width as you page.
export type PageItem = number | "gap";

const MAX_ITEMS = 7;

export const pageWindow = (current: number, total: number): PageItem[] => {
  if (total < 1) return [];
  const page = Math.min(Math.max(1, current), total);
  const range = (from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

  if (total <= MAX_ITEMS) return range(1, total);
  if (page <= 4) return [...range(1, 5), "gap", total];
  if (page >= total - 3) return [1, "gap", ...range(total - 4, total)];
  return [1, "gap", page - 1, page, page + 1, "gap", total];
};
