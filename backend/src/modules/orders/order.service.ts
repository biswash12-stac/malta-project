import { createHash } from "node:crypto";
import mongoose, { Types, type HydratedDocument, type QueryFilter } from "mongoose";
import { AppError } from "../../utils/app-error.js";
import type { PaginationQuery } from "../../utils/common.schema.js";
import { pageOf, skipFor } from "../../utils/pagination.js";
import { paymentProviders } from "../payments/payment.registry.js";
import { ProductModel } from "../products/product.model.js";
import { notInHiddenCategory } from "../products/product.service.js";
import {
  createOrderNotifications,
  wakeNotificationWorker,
} from "../notifications/notification.service.js";
import { IdempotencyKeyModel } from "./idempotency-key.model.js";
import { nextOrderNumber, startOfMaltaDay } from "./order-number.js";
import { OrderModel, type Order, type OrderHistoryEntry } from "./order.model.js";
import {
  normalizePhone,
  type AdminOrderQuery,
  type EditOrderInput,
  type PlaceOrderInput,
} from "./order.schema.js";
import { canTransition, isFinalStatus, type OrderStatus } from "./order.status.js";

const MIN_ORDER_CENTS = 2000;
const FREE_DELIVERY_FROM_CENTS = 3000;
const DELIVERY_FEE_CENTS = 500;
// Customers may change or cancel a pending order for this long after placing it (client decision,
// 2026-11-22). After that, or once the shop confirms it, only the admin can change it.
export const CUSTOMER_EDIT_WINDOW_MS = 60 * 60 * 1000;

const deliveryFeeFor = (subtotal: number) =>
  subtotal >= FREE_DELIVERY_FROM_CENTS ? 0 : DELIVERY_FEE_CENTS;

const editDeadline = (order: { createdAt: Date }) =>
  new Date(order.createdAt.getTime() + CUSTOMER_EDIT_WINDOW_MS);

// When the customer can still change the order, the moment that ends; otherwise null.
const editableUntilOf = (order: { status: OrderStatus; createdAt: Date }) =>
  order.status === "pending" && editDeadline(order).getTime() > Date.now()
    ? editDeadline(order)
    : null;

const assertCustomerCanChange = (order: { status: OrderStatus; createdAt: Date }) => {
  if (order.status !== "pending") {
    throw new AppError(
      409,
      "ORDER_NOT_EDITABLE",
      `A ${order.status} order can no longer be changed`,
      {
        reason: "status",
        status: order.status,
      }
    );
  }
  if (editDeadline(order).getTime() <= Date.now()) {
    throw new AppError(
      409,
      "ORDER_NOT_EDITABLE",
      "The 60 minutes for changing this order have passed",
      { reason: "expired" }
    );
  }
};

const CUSTOMER_LIST_FIELDS =
  "orderNumber total status paymentStatus estimatedDeliveryDate createdAt";
// The purchase cost is internal: customers never see it.
const CUSTOMER_DETAIL_EXCLUDED =
  "-user -__v -statusHistory.by -statusHistory.note -items.costSnapshot";
const ADMIN_LIST_FIELDS = `${CUSTOMER_LIST_FIELDS} delivery.name delivery.phone delivery.locality deletedAt`;

const itemsUnavailable = (items: { productId: string; available: number }[]) =>
  new AppError(409, "ITEMS_UNAVAILABLE", "Some items are no longer available", { items });

// The order an earlier checkout with this key placed, or null if the key is new.
const replayOrder = async (userId: string, key: string, requestHash: string) => {
  const saved = await IdempotencyKeyModel.findOne({ user: userId, key })
    .select("requestHash order")
    .lean();
  if (!saved) return null;
  if (saved.requestHash !== requestHash) {
    throw new AppError(
      422,
      "IDEMPOTENCY_KEY_REUSED",
      "This Idempotency-Key was already used for a different order"
    );
  }
  return getMyOrder(userId, String(saved.order));
};

const isDuplicateKeyError = (err: unknown) => (err as { code?: unknown } | null)?.code === 11000;

export const placeOrder = async (
  userId: string,
  input: PlaceOrderInput,
  idempotencyKey?: string
) => {
  const requestHash = createHash("sha256").update(JSON.stringify(input)).digest("hex");
  if (idempotencyKey) {
    const previous = await replayOrder(userId, idempotencyKey, requestHash);
    if (previous) return previous;
  }

  try {
    return await createOrder(userId, input, idempotencyKey, requestHash);
  } catch (err) {
    // A parallel request with the same key committed first, and this one rolled back.
    if (idempotencyKey && isDuplicateKeyError(err)) {
      const previous = await replayOrder(userId, idempotencyKey, requestHash);
      if (previous) return previous;
    }
    throw err;
  }
};

const createOrder = async (
  userId: string,
  { items, delivery }: PlaceOrderInput,
  idempotencyKey: string | undefined,
  requestHash: string
) => {
  const visible = await notInHiddenCategory();
  const orderId = new Types.ObjectId();

  const order = await mongoose.connection.transaction(async (session) => {
    // First, so a parallel request with the same key fails before it touches any stock.
    if (idempotencyKey) {
      await IdempotencyKeyModel.create(
        [{ user: userId, key: idempotencyKey, requestHash, order: orderId }],
        { session }
      );
    }

    const products = await ProductModel.find({
      _id: { $in: items.map(({ productId }) => productId) },
      isActive: true,
      ...visible,
    })
      .select("nameEn unit price offerPrice stock sku costPrice")
      .session(session)
      .lean();
    const byId = new Map(products.map((product) => [String(product._id), product]));

    const unavailable = items.filter(
      ({ productId, qty }) => (byId.get(productId)?.stock ?? 0) < qty
    );
    if (unavailable.length > 0) {
      throw itemsUnavailable(
        unavailable.map(({ productId }) => ({
          productId,
          available: byId.get(productId)?.stock ?? 0,
        }))
      );
    }

    const lines = products.map((product) => ({
      productId: product._id,
      nameSnapshot: product.nameEn,
      unitSnapshot: product.unit,
      priceSnapshot: product.offerPrice ?? product.price,
      ...(product.sku && { skuSnapshot: product.sku }),
      ...(typeof product.costPrice === "number" && { costSnapshot: product.costPrice }),
      qty: items.find(({ productId }) => productId === String(product._id))?.qty ?? 0,
    }));
    const subtotal = lines.reduce((sum, line) => sum + line.priceSnapshot * line.qty, 0);
    // R-09: a price that changed since the customer saw it must be confirmed first. Refused before any
    // stock is reserved, so the checkout key stays free for the confirmed attempt.
    const changed = lines.flatMap(({ productId, priceSnapshot }) => {
      const shownPrice = items.find((item) => item.productId === String(productId))?.price;
      return shownPrice === priceSnapshot
        ? []
        : [{ productId: String(productId), shownPrice, currentPrice: priceSnapshot }];
    });
    if (changed.length > 0) {
      const fee = deliveryFeeFor(subtotal);
      throw new AppError(409, "PRICES_CHANGED", "Some prices changed since you saw them", {
        items: changed,
        subtotal,
        deliveryFee: fee,
        total: subtotal + fee,
      });
    }
    if (subtotal < MIN_ORDER_CENTS) {
      throw new AppError(400, "MINIMUM_ORDER_NOT_MET", "The order is below the minimum amount", {
        minimum: MIN_ORDER_CENTS,
        subtotal,
      });
    }
    const deliveryFee = deliveryFeeFor(subtotal);

    // The stock condition stays even after the check above: it's what stops overselling.
    const { modifiedCount } = await ProductModel.bulkWrite(
      items.map(({ productId, qty }) => ({
        updateOne: {
          filter: { _id: productId, stock: { $gte: qty } },
          update: { $inc: { stock: -qty } },
        },
      })),
      { session }
    );
    if (modifiedCount !== items.length) throw itemsUnavailable([]);

    const by = new Types.ObjectId(userId);
    const created = new OrderModel({
      _id: orderId,
      orderNumber: await nextOrderNumber(),
      user: by,
      items: lines,
      subtotal,
      deliveryFee,
      total: subtotal + deliveryFee,
      delivery,
      statusHistory: [{ status: "pending", at: new Date(), by }],
    });
    await created.save({ session });
    // The emails are queued with the order, so they exist exactly when the order does.
    await createOrderNotifications(orderId, session);
    return created;
  });

  // After the commit, and not awaited: email never delays or fails a checkout.
  wakeNotificationWorker();
  await paymentProviders[order.paymentMethod].createPayment(order);
  return getMyOrder(userId, order.id);
};

export const listMyOrders = async (userId: string, pagination: PaginationQuery) => {
  const filter = { user: userId };
  const [items, total] = await Promise.all([
    OrderModel.find(filter)
      .select(CUSTOMER_LIST_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skipFor(pagination))
      .limit(pagination.limit)
      .lean(),
    OrderModel.countDocuments(filter),
  ]);
  return pageOf(items, total, pagination);
};

// A status never repeats, and later entries with the same status are admin edits, not timeline steps.
const timelineOf = (history: Pick<OrderHistoryEntry, "status" | "at">[]) =>
  history.filter(({ status }, i) => history.findIndex((h) => h.status === status) === i);

// 404, not 403, so customers can't learn which order ids exist.
export const getMyOrder = async (userId: string, id: string) => {
  const order = await OrderModel.findOne({ _id: id, user: userId })
    .select(CUSTOMER_DETAIL_EXCLUDED)
    .lean();
  if (!order) throw AppError.notFound("Order not found");
  return {
    ...order,
    statusHistory: timelineOf(order.statusHistory),
    editableUntil: editableUntilOf(order),
  };
};

const belowMinimum = (subtotal: number) =>
  new AppError(400, "MINIMUM_ORDER_NOT_MET", "The order is below the minimum amount", {
    minimum: MIN_ORDER_CENTS,
    subtotal,
  });

// The customer changes their own pending order within the window. One transaction: the order and
// every stock change commit together. A parallel change to the same order (another edit, a cancel,
// or the admin confirming it) conflicts, and the retry re-reads the order and checks it again.
export const editMyOrder = async (userId: string, id: string, input: EditOrderInput) => {
  const visible = await notInHiddenCategory();
  await mongoose.connection.transaction(async (session) => {
    // 404 for someone else's order, as with reading it.
    const order = await OrderModel.findOne({ _id: id, user: userId }).session(session);
    if (!order) throw AppError.notFound("Order not found");
    assertCustomerCanChange(order);
    const notes: string[] = [];

    if (input.items) {
      const current = new Map(order.items.map((item) => [String(item.productId), item]));
      if (input.items.some(({ productId }) => !current.has(productId))) {
        throw AppError.badRequest("Invalid input", {
          items: ["Only products already in this order can be changed"],
        });
      }
      const wanted = new Map(input.items.map(({ productId, qty }) => [productId, qty]));
      const changes = [...current].map(([productId, item]) => ({
        productId,
        delta: (wanted.get(productId) ?? 0) - item.qty,
      }));

      // Prices stay the checkout prices; totals and the delivery fee are worked out here.
      const lines = order.items
        .filter((item) => wanted.has(String(item.productId)))
        .map((item) => ({
          productId: item.productId,
          nameSnapshot: item.nameSnapshot,
          unitSnapshot: item.unitSnapshot,
          priceSnapshot: item.priceSnapshot,
          ...(item.skuSnapshot && { skuSnapshot: item.skuSnapshot }),
          ...(typeof item.costSnapshot === "number" && { costSnapshot: item.costSnapshot }),
          qty: wanted.get(String(item.productId)) ?? 0,
        }));
      const subtotal = lines.reduce((sum, line) => sum + line.priceSnapshot * line.qty, 0);
      if (subtotal < MIN_ORDER_CENTS) throw belowMinimum(subtotal);

      // More of a product: only while it is still sold and in stock (the same rule as checkout).
      const increases = changes.filter(({ delta }) => delta > 0);
      if (increases.length > 0) {
        const { modifiedCount } = await ProductModel.bulkWrite(
          increases.map(({ productId, delta }) => ({
            updateOne: {
              filter: { _id: productId, isActive: true, ...visible, stock: { $gte: delta } },
              update: { $inc: { stock: -delta } },
            },
          })),
          { session }
        );
        if (modifiedCount !== increases.length) {
          const products = await ProductModel.find({
            _id: { $in: increases.map((c) => c.productId) },
          })
            .select("stock isActive")
            .session(session)
            .lean();
          throw itemsUnavailable(
            increases.map(({ productId }) => {
              const product = products.find((p) => String(p._id) === productId);
              return { productId, available: product?.isActive ? product.stock : 0 };
            })
          );
        }
      }
      // Fewer or removed: the difference goes back to stock, even for a product no longer sold.
      const decreases = changes.filter(({ delta }) => delta < 0);
      if (decreases.length > 0) {
        await ProductModel.bulkWrite(
          decreases.map(({ productId, delta }) => ({
            updateOne: { filter: { _id: productId }, update: { $inc: { stock: -delta } } },
          })),
          { session }
        );
      }

      order.set("items", lines);
      order.subtotal = subtotal;
      order.deliveryFee = deliveryFeeFor(subtotal);
      order.total = subtotal + order.deliveryFee;
      notes.push(
        `Customer changed the items: ${lines.map((l) => `${l.nameSnapshot} x${l.qty}`).join(", ")}`
      );
    }

    if (input.delivery) {
      const fields = Object.keys(input.delivery) as (keyof typeof input.delivery)[];
      for (const field of fields) order.set(`delivery.${field}`, input.delivery[field]);
      notes.push(`Customer corrected the delivery details: ${fields.join(", ")}`);
    }

    // Kept for the admin; the customer's timeline shows each status once (timelineOf).
    order.statusHistory.push({
      status: order.status,
      at: new Date(),
      by: new Types.ObjectId(userId),
      note: notes.join("; "),
    });
    await order.save({ session });
  });
  return getMyOrder(userId, id);
};

// The customer cancels their own pending order within the window. The status change and the stock
// return commit together; a second cancel (parallel or later) finds it cancelled and returns nothing.
export const cancelMyOrder = async (userId: string, id: string) => {
  await mongoose.connection.transaction(async (session) => {
    const order = await OrderModel.findOne({ _id: id, user: userId }).session(session);
    if (!order) throw AppError.notFound("Order not found");
    assertCustomerCanChange(order);

    order.status = "cancelled";
    order.statusHistory.push({
      status: "cancelled",
      at: new Date(),
      by: new Types.ObjectId(userId),
      note: "Cancelled by the customer",
    });
    await order.save({ session });
    await ProductModel.bulkWrite(
      order.items.map(({ productId, qty }) => ({
        updateOne: { filter: { _id: productId }, update: { $inc: { stock: qty } } },
      })),
      { session }
    );
  });
  return getMyOrder(userId, id);
};

const searchFilter = (q: string): QueryFilter<Order> =>
  /^NG-/i.test(q) ? { orderNumber: q.toUpperCase() } : { "delivery.phone": normalizePhone(q) };

export const listAdminOrders = async ({
  status,
  from,
  to,
  q,
  archived,
  ...pagination
}: AdminOrderQuery) => {
  const filter: QueryFilter<Order> = {
    // Archived orders have their own list; the normal one leaves them out.
    deletedAt: archived ? { $ne: null } : null,
    ...(status && { status }),
    ...((from || to) && {
      createdAt: { ...(from && { $gte: from }), ...(to && { $lte: to }) },
    }),
    ...(q && searchFilter(q)),
  };
  const [items, total] = await Promise.all([
    OrderModel.find(filter)
      .select(ADMIN_LIST_FIELDS)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skipFor(pagination))
      .limit(pagination.limit)
      .lean(),
    OrderModel.countDocuments(filter),
  ]);
  return pageOf(items, total, pagination);
};

export const getAdminOrder = async (id: string) => {
  const order = await OrderModel.findById(id)
    .select("-__v")
    .populate({ path: "user", select: "username email" })
    .lean();
  if (!order) throw AppError.notFound("Order not found");
  return order;
};

const logChange = (order: HydratedDocument<Order>, adminId: string, note = "") => {
  order.statusHistory.push({
    status: order.status,
    at: new Date(),
    by: new Types.ObjectId(adminId),
    note,
  });
};

// The transaction makes the status change and the stock return happen together, and a parallel
// change to the same order conflicts and retries, so a double cancel can't restore stock twice.
export const updateOrderStatus = async (
  adminId: string,
  id: string,
  status: OrderStatus,
  note?: string
) => {
  await mongoose.connection.transaction(async (session) => {
    const order = await OrderModel.findById(id).session(session);
    if (!order) throw AppError.notFound("Order not found");
    if (!canTransition(order.status, status)) {
      throw new AppError(
        409,
        "INVALID_STATUS_TRANSITION",
        `An order can't go from ${order.status} to ${status}`
      );
    }

    order.status = status;
    logChange(order, adminId, note);
    await order.save({ session });

    if (status === "cancelled") {
      await ProductModel.bulkWrite(
        order.items.map(({ productId, qty }) => ({
          updateOne: { filter: { _id: productId }, update: { $inc: { stock: qty } } },
        })),
        { session }
      );
    }
  });
  return getAdminOrder(id);
};

export const setDeliveryDate = async (adminId: string, id: string, date: Date | null) => {
  const order = await OrderModel.findById(id);
  if (!order) throw AppError.notFound("Order not found");
  if (isFinalStatus(order.status)) {
    throw AppError.conflict(`A ${order.status} order can't have its delivery date changed`);
  }

  order.estimatedDeliveryDate = date;
  const shown = date ? date.toISOString().slice(0, 10) : "cleared";
  logChange(order, adminId, `Estimated delivery date: ${shown}`);
  await order.save();
  return getAdminOrder(id);
};

export const markOrderPaid = async (adminId: string, id: string) => {
  const order = await OrderModel.findById(id);
  if (!order) throw AppError.notFound("Order not found");
  if (order.status !== "delivered") {
    throw AppError.conflict("Only a delivered order can be marked as paid");
  }
  if (order.paymentStatus !== "pending") {
    throw AppError.conflict(`This order's payment is already ${order.paymentStatus}`);
  }

  order.paymentStatus = "paid";
  logChange(order, adminId, "Cash collected");
  await order.save();
  return getAdminOrder(id);
};

// Archive (soft delete), admin-side only. Only a cancelled, unpaid order can be archived: delivered
// and paid orders are sales records and stay. One conditional update, so a status change at the same
// moment can't slip past the check. The customer still sees the order in their own history.
export const archiveOrder = async (adminId: string, id: string) => {
  const archived = await OrderModel.findOneAndUpdate(
    { _id: id, deletedAt: null, status: "cancelled", paymentStatus: { $ne: "paid" } },
    { $set: { deletedAt: new Date(), deletedBy: adminId } }
  )
    .select("_id")
    .lean();
  if (!archived) {
    const order = await OrderModel.findById(id).select("status deletedAt").lean();
    if (!order) throw AppError.notFound("Order not found");
    if (order.deletedAt)
      throw new AppError(409, "ORDER_ARCHIVED", "This order is already archived");
    throw new AppError(
      409,
      "ORDER_NOT_ARCHIVABLE",
      "Only cancelled orders can be archived. Delivered and paid orders are kept as sales records."
    );
  }
  return getAdminOrder(id);
};

export const restoreOrder = async (id: string) => {
  const restored = await OrderModel.findOneAndUpdate(
    { _id: id, deletedAt: { $ne: null } },
    { $set: { deletedAt: null, deletedBy: null } }
  )
    .select("_id")
    .lean();
  if (!restored) {
    if (!(await OrderModel.exists({ _id: id }))) throw AppError.notFound("Order not found");
    throw new AppError(409, "ORDER_NOT_ARCHIVED", "This order is not archived");
  }
  return getAdminOrder(id);
};

// FR-18. Totals are integer cents, and "today" follows Malta's calendar.
export const getAdminStats = async () => {
  const [revenue, ordersToday, pendingOrders] = await Promise.all([
    OrderModel.aggregate<{ total: number }>([
      { $match: { $or: [{ status: "delivered" }, { paymentStatus: "paid" }] } },
      { $group: { _id: null, total: { $sum: "$total" } } },
    ]),
    OrderModel.countDocuments({ createdAt: { $gte: startOfMaltaDay() }, deletedAt: null }),
    OrderModel.countDocuments({ status: "pending", deletedAt: null }),
  ]);
  return { totalRevenue: revenue[0]?.total ?? 0, ordersToday, pendingOrders };
};
