// Live search results are stored with the query that produced them. They count only while that is
// still the query typed: otherwise (typed on, or the newer request failed) nothing is shown or
// opened, so Enter can't jump to a product from an older search. `settled` means the current query
// has its answer, so "No products found" (or, when `failed`, an error) is true rather than "still
// loading".
export type StoredSearch<T> = { query: string; items: T[]; failed?: boolean };

export const searchState = <T>(
  stored: StoredSearch<T> | null,
  typed: string
): { items: T[]; settled: boolean; failed: boolean } => {
  const query = typed.trim();
  if (!query || !stored || stored.query !== query) return { items: [], settled: false, failed: false };
  return { items: stored.items, settled: true, failed: stored.failed === true };
};

// Suggestions start at two characters: one matches the start of too many words to be useful, and
// waiting keeps requests down. Enter still runs a full search for anything typed.
export const MIN_SEARCH_LENGTH = 2;
export const searchable = (typed: string): boolean => [...typed.trim()].length >= MIN_SEARCH_LENGTH;

// The highlighted suggestion after a key press, -1 for none. Arrows wrap; Home and End jump.
export const moveActive = (current: number, count: number, key: string): number => {
  if (count === 0) return -1;
  switch (key) {
    case "ArrowDown":
      return current < 0 || current >= count - 1 ? 0 : current + 1;
    case "ArrowUp":
      return current <= 0 ? count - 1 : current - 1;
    case "Home":
      return 0;
    case "End":
      return count - 1;
    default:
      return current;
  }
};
