// Helpers for the customer's order page: what an edit sends, the preview of its subtotal, the time
// left to change the order, friendly error messages, and the progress steps. The backend enforces
// every rule (own order, pending, 60 minutes, stock, minimum); these only shape requests and display.
import type { OrderDelivery, OrderItem, OrderStatus } from "@/types/order";
import { ApiError, apiErrorMessage } from "./api/client.ts";
import { MINIMUM_ORDER } from "./delivery.ts";
import { formatPrice } from "./money.ts";
import { STATUS_PATH } from "./order-display.ts";

// productId → quantity; 0 means the product is removed.
export type DraftQuantities = Record<string, number>;

export const draftFromOrder = (items: OrderItem[]): DraftQuantities =>
  Object.fromEntries(items.map(({ productId, qty }) => [productId, qty]));

// The order's full new item list for PATCH /orders/:id, or null when nothing changed.
export const itemsChange = (items: OrderItem[], draft: DraftQuantities) => {
  const changed = items.some(({ productId, qty }) => (draft[productId] ?? qty) !== qty);
  if (!changed) return null;
  return items
    .map(({ productId, qty }) => ({ productId, qty: draft[productId] ?? qty }))
    .filter(({ qty }) => qty > 0);
};

// A preview with the prices charged at checkout, which the backend keeps; its answer is what counts.
export const draftSubtotal = (items: OrderItem[], draft: DraftQuantities) =>
  items.reduce((sum, { productId, qty, priceSnapshot }) => sum + priceSnapshot * (draft[productId] ?? qty), 0);

export type DeliveryDraft = Pick<OrderDelivery, "phone" | "address" | "locality">;

// Only the fields that really changed (compared trimmed), or null.
export const deliveryChange = (current: DeliveryDraft, draft: DeliveryDraft) => {
  const changes: Partial<DeliveryDraft> = {};
  for (const field of ["phone", "address", "locality"] as const) {
    const value = draft[field].trim();
    if (value !== current[field].trim()) changes[field] = value;
  }
  return Object.keys(changes).length > 0 ? changes : null;
};

// Whole minutes left (rounded up) until the order can no longer be changed, or null.
export const minutesLeft = (editableUntil: string | null, now: number) => {
  if (!editableUntil) return null;
  const ms = Date.parse(editableUntil) - now;
  return ms > 0 ? Math.ceil(ms / 60_000) : null;
};

export const changeWindowText = (minutes: number) =>
  `${minutes} ${minutes === 1 ? "minute" : "minutes"} left`;

export const orderChangeErrorMessage = (err: unknown): string => {
  if (err instanceof ApiError) {
    const details = (err.details ?? {}) as { reason?: string };
    if (err.code === "ORDER_NOT_EDITABLE") {
      return details.reason === "expired"
        ? "The 60 minutes for changing this order have passed, so it can no longer be changed online."
        : "The shop has already confirmed this order, so it can no longer be changed online.";
    }
    if (err.code === "ITEMS_UNAVAILABLE") {
      return "There isn't enough stock for the quantity you chose. Try a smaller quantity.";
    }
    if (err.code === "MINIMUM_ORDER_NOT_MET") {
      return `Orders need a subtotal of at least ${formatPrice(MINIMUM_ORDER)}. Add more, or cancel the order instead.`;
    }
    if (err.code === "NETWORK_ERROR") return "We couldn't reach the shop. Check your connection and try again.";
  }
  return apiErrorMessage(err, "Something went wrong. Please try again.");
};

export type ProgressStep = {
  status: OrderStatus;
  state: "done" | "current" | "upcoming" | "cancelled";
  at: string | null;
};

// The steps of the backend's status path. A cancelled order shows the steps it reached, then Cancelled.
export const progressSteps = (
  status: OrderStatus,
  history: { status: OrderStatus; at: string }[]
): ProgressStep[] => {
  const reachedAt = new Map(history.map((entry) => [entry.status, entry.at]));
  if (status === "cancelled") {
    return [
      ...STATUS_PATH.filter((s) => reachedAt.has(s)).map((s) => ({ status: s, state: "done" as const, at: reachedAt.get(s) ?? null })),
      { status: "cancelled", state: "cancelled", at: reachedAt.get("cancelled") ?? null },
    ];
  }
  const current = STATUS_PATH.indexOf(status);
  return STATUS_PATH.map((s, i) => ({
    status: s,
    state: i < current ? "done" : i === current ? "current" : "upcoming",
    at: reachedAt.get(s) ?? null,
  }));
};
