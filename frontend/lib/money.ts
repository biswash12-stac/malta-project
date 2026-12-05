// All amounts from the backend are integer euro cents. Show them with one formatter, e.g. €12.50.
const euro = new Intl.NumberFormat("en-MT", { style: "currency", currency: "EUR" });

export const formatPrice = (cents: number): string => euro.format(cents / 100);

// An amount typed by the admin ("12.50", or "12,50") as integer cents. Returns null for anything
// that isn't a plain non-negative amount with at most two decimals, so nothing is rounded silently.
export const eurosToCents = (input: string): number | null => {
  const match = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(input.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
};

// Cents as an editable amount for a form field, e.g. 1250 → "12.50".
// A form field holding a whole number (e.g. stock): digits only, so "" isn't read as 0 and "1e2",
// "0x10" or "2.5" aren't accepted. null when it isn't a plain whole number.
export const parseWholeNumber = (input: string): number | null => {
  const text = input.trim();
  return /^\d{1,9}$/.test(text) ? Number(text) : null;
};

export const centsToEuroInput =(cents: number | null | undefined): string =>
  cents === null || cents === undefined ? "" : (cents / 100).toFixed(2);

// The price a customer pays: the offer price while there is one (the backend charges the same).
export const effectivePrice = (product: { price: number; offerPrice: number | null }): number =>
  product.offerPrice ?? product.price;
