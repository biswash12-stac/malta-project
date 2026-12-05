// Order shapes from backend/API.md → Orders and Admin orders (backend/src/modules/orders/*).
// Money is integer euro cents; dates are ISO strings; ids are 24-character hex strings.

export type OrderStatus = "pending" | "confirmed" | "packed" | "out_for_delivery" | "delivered" | "cancelled";

export type PaymentStatus = "pending" | "paid" | "failed" | "refunded";

export type OrderItem = {
  productId: string;
  nameSnapshot: string;
  unitSnapshot: string;
  priceSnapshot: number; // what the customer is charged per unit
  skuSnapshot?: string; // the product's SKU at checkout; absent without one and on older orders
  qty: number;
};

export type OrderDelivery = {
  name: string;
  phone: string; // stored without +356
  address: string;
  locality: string;
  note: string; // "" when there is none
};

// GET /orders/mine items.
export type OrderSummary = {
  _id: string;
  orderNumber: string; // NG-YYYYMMDD-0001
  total: number;
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  estimatedDeliveryDate: string | null;
  createdAt: string;
};

// GET /orders/:id and the POST /orders response. The customer's history has no `by` or `note`.
export type CustomerOrder = OrderSummary & {
  items: OrderItem[];
  subtotal: number;
  deliveryFee: number;
  delivery: OrderDelivery;
  paymentMethod: "COD";
  statusHistory: { status: OrderStatus; at: string }[];
  updatedAt: string;
  // Until when the customer may still change or cancel it (pending, within 60 minutes); else null.
  editableUntil: string | null;
};

// GET /admin/orders items.
export type AdminOrderSummary = OrderSummary & {
  delivery: Pick<OrderDelivery, "name" | "phone" | "locality">;
  deletedAt?: string | null; // set when archived (admin-only); absent on older orders
};

// GET /admin/orders/:id and the admin PATCH responses.
export type AdminOrder = Omit<CustomerOrder, "statusHistory"> & {
  user: { _id: string; username: string; email: string } | null;
  deletedAt?: string | null; // set when an admin archived it (only cancelled, unpaid orders)
  statusHistory: { status: OrderStatus; at: string; by: string; note: string }[];
};

// POST /orders body. Strict on the backend: only each line's shown price (compared, never charged);
// no totals, fees, email or payment fields.
export type PlaceOrderInput = {
  // 1–50 items, qty 1–99, each product once. price: the unit price (cents) the customer was shown;
  // the backend only compares it (409 PRICES_CHANGED on a difference) and never charges it.
  items: { productId: string; qty: number; price: number }[];
  delivery: {
    name: string; // 1–100
    phone: string; // 7–15 digits after normalising
    address: string; // 1–300
    locality: string; // 1–100, anywhere in Malta
    note?: string; // ≤ 500
  };
};

// PATCH /orders/:id body (the customer's own pending order, within 60 minutes). `items` is the full
// new list of products already in the order; only the order's phone, address and locality change.
export type EditOrderInput = {
  items?: { productId: string; qty: number }[];
  delivery?: Partial<Pick<OrderDelivery, "phone" | "address" | "locality">>;
};

// Error details the checkout handles.
export type ItemsUnavailableDetails = { items: { productId: string; available: number }[] };
export type MinimumOrderDetails = { minimum: number; subtotal: number };

// GET /admin/stats.
export type AdminStats = { totalRevenue: number; ordersToday: number; pendingOrders: number };
