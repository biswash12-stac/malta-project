// Building the POST /orders request (backend/API.md → Orders). Pure functions, so they're tested.
import { deliveryPreview, MINIMUM_ORDER } from "./delivery.ts";
import { formatPrice } from "./money.ts";
import type { CartItem } from "./shop-storage.ts";
import type { PlaceOrderInput } from "@/types/order";

export const NOTE_MAX_LENGTH = 500; // delivery.note on the backend

// The message for a 409 ITEMS_UNAVAILABLE. The backend lists the short lines (with what's left),
// except when stock ran out during the order itself (two buyers, last units): then the list is
// empty, nothing was ordered, and trying again (same idempotency key) is the right step.
export const itemsUnavailableMessage = (
  items: readonly { productId: string; available: number }[],
): string =>
  items.length > 0
    ? "Some items aren't available in the quantity you chose. Update your cart to continue."
    : "Stock changed while your order was being placed. Nothing was ordered; please try again.";

export type DeliveryForm = {
  name: string;
  phone: string;
  address: string;
  locality: string;
  time: string; // optional preferred delivery time (decision 2026-11-18: sent inside the note)
  instructions: string; // optional
};

// "Preferred time: after 6pm" on its own line, then the instructions. Either may be empty.
// Never truncates: the caller checks NOTE_MAX_LENGTH and asks the customer to shorten it.
export const buildDeliveryNote = ({
  time,
  instructions,
}: Pick<DeliveryForm, "time" | "instructions">) => {
  const parts = [
    time.trim() ? `Preferred time: ${time.trim()}` : "",
    instructions.trim(),
  ].filter(Boolean);
  return parts.length > 0 ? parts.join("\n") : undefined;
};

export const buildPlaceOrderInput = (
  cart: CartItem[],
  form: DeliveryForm,
): PlaceOrderInput => {
  const note = buildDeliveryNote(form);
  return {
    items: cart.map((item) => ({
      productId: item.id,
      qty: item.quantity,
      price: item.price,
    })),
    delivery: {
      name: form.name.trim(),
      phone: form.phone.trim(),
      address: form.address.trim(),
      locality: form.locality.trim(),
      ...(note !== undefined && { note }),
    },
  };
};

// One Idempotency-Key per checkout, kept until an order is placed, whatever the customer edits.
// - A failed attempt (out of stock, below the minimum, invalid input) stores nothing on the backend,
//   so the same key works for the corrected order.
// - An attempt that succeeded but whose response was lost has bound the key. Sending the same key
//   again returns that order, or, if the details changed, a 422 IDEMPOTENCY_KEY_REUSED that the
//   checkout turns into "check My Orders": never a silent second order.
// A new key per edit would let a cosmetic change (the backend normalises phone numbers) place a
// duplicate cash-on-delivery order.
export const createIdempotencyKeys = (
  newKey: () => string = () => crypto.randomUUID(),
) => {
  let key: string | null = null;
  return {
    current(): string {
      key ??= newKey();
      return key;
    },
    // After an order is placed, or once the customer has been told to check My Orders.
    reset() {
      key = null;
    },
  };
};

// R-09: 409 PRICES_CHANGED. Each line whose price differs from the one shown, with the order's totals
// at today's prices. Nothing was ordered; placing the order again with the new prices confirms them.
export type PriceChange = {
  productId: string;
  shownPrice: number;
  currentPrice: number;
};
export type PricesChanged = {
  items: PriceChange[];
  subtotal: number;
  deliveryFee: number;
  total: number;
};

export const isPricesChanged = (details: unknown): details is PricesChanged => {
  if (!details || typeof details !== "object") return false;
  const d = details as Record<string, unknown>;
  return (
    Array.isArray(d.items) &&
    d.items.length > 0 &&
    d.items.every(
      (i) =>
        i &&
        typeof i === "object" &&
        typeof (i as PriceChange).productId === "string" &&
        Number.isInteger((i as PriceChange).shownPrice) &&
        Number.isInteger((i as PriceChange).currentPrice),
    ) &&
    [d.subtotal, d.deliveryFee, d.total].every(Number.isInteger)
  );
};

// The cart with today's prices on the changed lines, so the summary shows the total being confirmed.
export const applyCurrentPrices = (
  cart: CartItem[],
  changes: readonly PriceChange[],
): CartItem[] => {
  const current = new Map(changes.map((c) => [c.productId, c.currentPrice]));
  return cart.map((item) =>
    current.has(item.id) ? { ...item, price: current.get(item.id)! } : item,
  );
};

export const pricesChangedMessage = (
  details: PricesChanged,
  cart: readonly CartItem[],
): string => {
  const names = new Map(cart.map((item) => [item.id, item.name]));
  const lines = details.items
    .map(
      (c) =>
        `${names.get(c.productId) ?? "An item"}: ${formatPrice(c.shownPrice)} → ${formatPrice(c.currentPrice)}`,
    )
    .join("; ");
  // A price drop can take the order under the minimum, which disables Place Order: say so instead.
  const next = deliveryPreview(details.subtotal).meetsMinimum
    ? "Check your order and press Place Order again to confirm."
    : `That is below the ${formatPrice(MINIMUM_ORDER)} minimum: add items to place your order.`;
  return `Prices changed since you added these items (${lines}). The total is now ${formatPrice(details.total)}. ${next}`;
};
