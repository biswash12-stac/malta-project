// Customer order calls (backend/API.md → Orders). Login required for all of them.
import { apiFetch } from "../lib/api/client.ts";
import type { Paginated } from "@/types/api";
import type { CustomerOrder, EditOrderInput, OrderSummary, PlaceOrderInput } from "@/types/order";

// 201 { order }. Repeating the same Idempotency-Key returns the first order instead of a new one.
export const placeOrder = async (input: PlaceOrderInput, idempotencyKey: string): Promise<CustomerOrder> =>
  (
    await apiFetch<{ order: CustomerOrder }>("/orders", {
      method: "POST",
      body: input,
      headers: { "Idempotency-Key": idempotencyKey },
    })
  ).order;

// Newest first.
export const listMyOrders = (page = 1, limit = 10, signal?: AbortSignal) =>
  apiFetch<Paginated<OrderSummary>>(`/orders/mine?page=${page}&limit=${limit}`, { signal });

// Another customer's order answers 404, the same as a missing one.
export const getMyOrder = async (id: string, signal?: AbortSignal): Promise<CustomerOrder> =>
  (await apiFetch<{ order: CustomerOrder }>(`/orders/${encodeURIComponent(id)}`, { signal })).order;

// Changes the customer's own pending order within 60 minutes. 409 ORDER_NOT_EDITABLE once it can't.
export const editMyOrder = async (id: string, input: EditOrderInput): Promise<CustomerOrder> =>
  (await apiFetch<{ order: CustomerOrder }>(`/orders/${encodeURIComponent(id)}`, { method: "PATCH", body: input })).order;

// Cancels it (the same rules). The backend returns the stock once.
export const cancelMyOrder = async (id: string): Promise<CustomerOrder> =>
  (await apiFetch<{ order: CustomerOrder }>(`/orders/${encodeURIComponent(id)}/cancel`, { method: "POST" })).order;
