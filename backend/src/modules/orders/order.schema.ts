import { z } from "zod";
import { objectIdSchema, paginationQuerySchema } from "../../utils/common.schema.js";
import { ORDER_STATUSES } from "./order.status.js";

// Malta's country code is dropped, so "+356 7912 3456" and "79123456" are the same when searched.
export const normalizePhone = (value: string) =>
  value.replace(/[\s()-]/g, "").replace(/^(\+|00)356/, "");

const orderItemSchema = z.strictObject({
  productId: objectIdSchema.toLowerCase(),
  qty: z.number().int().min(1).max(99),
});

// Checkout lines also carry the unit price the customer was shown (cents). It is only compared with
// the current price (a difference is a 409 PRICES_CHANGED for the customer to confirm), never charged.
const checkoutItemSchema = orderItemSchema.extend({
  price: z.number().int().positive(),
});

const eachProductOnce = (items: { productId: string }[]) =>
  new Set(items.map(({ productId }) => productId)).size === items.length;

// Shared by checkout and the customer's order edit, so both accept exactly the same values.
const deliveryPhone = z
  .string()
  .trim()
  .max(30)
  .transform(normalizePhone)
  .pipe(z.string().regex(/^\+?\d{7,15}$/, "Invalid phone number"));
const deliveryAddress = z.string().trim().min(1).max(300);
// Delivery covers all of Malta, so any locality is accepted for now.
const deliveryLocality = z.string().trim().min(1).max(100);

// Strict: deliveryFee and totals are always worked out by the server, so sending them is a 400.
export const placeOrderSchema = z.strictObject({
  items: z
    .array(checkoutItemSchema)
    .min(1)
    .max(50)
    .refine(eachProductOnce, "Each product can only appear once"),
  delivery: z.strictObject({
    name: z.string().trim().min(1).max(100),
    phone: deliveryPhone,
    address: deliveryAddress,
    locality: deliveryLocality,
    note: z.string().trim().max(500).optional(),
  }),
});

// A customer's change to their own pending order (client decision, 2026-11-22). `items` is the
// order's full new list: quantities change, and a product left out is removed. Only the order's
// phone, address and locality can be corrected. Strict, so prices, totals or a status are a 400.
export const editOrderSchema = z
  .strictObject({
    items: z
      .array(orderItemSchema)
      .min(1, "To remove every item, cancel the order")
      .max(50)
      .refine(eachProductOnce, "Each product can only appear once")
      .optional(),
    delivery: z
      .strictObject({
        phone: deliveryPhone.optional(),
        address: deliveryAddress.optional(),
        locality: deliveryLocality.optional(),
      })
      .refine((d) => Object.keys(d).length > 0, "Send at least one delivery detail to change")
      .optional(),
  })
  .refine((body) => body.items !== undefined || body.delivery !== undefined, {
    message: "Send items or delivery details to change",
  });

const dateFilter = z.iso
  .datetime({ offset: true })
  .transform((value) => new Date(value))
  .optional();

export const adminOrderQuerySchema = paginationQuerySchema.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  from: dateFilter,
  to: dateFilter,
  q: z.string().trim().min(1).max(50).optional(),
  // true lists only archived orders; without it the admin list leaves them out.
  archived: z
    .enum(["true", "false"])
    .transform((value) => value === "true")
    .optional(),
});

// GET /admin/analytics: Malta calendar days, both inclusive, at most two years.
const MAX_ANALYTICS_DAYS = 731;
const DAY_MS = 86_400_000;
export const analyticsQuerySchema = z
  .strictObject({ from: z.iso.date(), to: z.iso.date() })
  .refine(({ from, to }) => from <= to, { path: ["to"], message: "Must be on or after from" })
  .refine(
    ({ from, to }) => (Date.parse(to) - Date.parse(from)) / DAY_MS + 1 <= MAX_ANALYTICS_DAYS,
    { path: ["to"], message: `The range can be at most ${MAX_ANALYTICS_DAYS} days` }
  );
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;

export const updateStatusSchema = z.strictObject({
  status: z.enum(ORDER_STATUSES),
  note: z.string().trim().max(500).optional(),
});

export const updateDeliveryDateSchema = z.strictObject({
  estimatedDeliveryDate: z.iso
    .date()
    .transform((value) => new Date(value))
    .nullable(),
});

// Cash on delivery can only become paid. Other payment statuses wait for digital payment.
export const updatePaymentSchema = z.strictObject({
  paymentStatus: z.literal("paid"),
});

export type PlaceOrderInput = z.infer<typeof placeOrderSchema>;
export type EditOrderInput = z.infer<typeof editOrderSchema>;
export type AdminOrderQuery = z.infer<typeof adminOrderQuerySchema>;
export type UpdateStatusInput = z.infer<typeof updateStatusSchema>;

// Takes no params, so any query string returns a 400.
export const adminStatsQuerySchema = z.strictObject({});

// Optional Idempotency-Key header on checkout: printable ASCII with no spaces, such as a UUID.
export const idempotencyKeySchema = z
  .string()
  .regex(/^[!-~]{1,255}$/, "Must be 1 to 255 printable characters with no spaces")
  .optional();
