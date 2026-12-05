import { maltaMidnight } from "./order-number.js";
import { OrderModel } from "./order.model.js";
import type { AnalyticsQuery } from "./order.schema.js";
import { ORDER_STATUSES, isFinalStatus } from "./order.status.js";

// Admin Sales & Analytics (GET /admin/analytics). Definitions (backend/API.md → Admin analytics):
// - Revenue is earned on delivery. A delivered order counts on the Malta calendar day of its
//   "delivered" status entry; pending, confirmed, packed and out-for-delivery orders are reported
//   separately as pending value; cancelled orders and refunded payments never count.
// - Revenue = what delivered customers paid (order total: product lines at the price each order
//   charged, offers included, plus the delivery fee). Product revenue and delivery fees are also
//   reported apart.
// - Gross profit = product revenue minus cost of goods, only on order lines that carry the
//   purchase-cost snapshot taken at checkout. Lines without one (older orders, products with no cost)
//   are left out of both figures and reported as unavailable, never as zero. No operating expenses are
//   recorded, so no net profit is claimed.
// Aggregated in MongoDB: the delivered-order match uses the { status, createdAt } index (an order is
// always created before it is delivered), so only delivered orders up to the range's end are read.

const TIMEZONE = "Europe/Malta";
const DAY_MS = 86_400_000;
const OPEN_STATUSES = ORDER_STATUSES.filter((status) => !isFinalStatus(status));

// Calendar arithmetic on "YYYY-MM-DD" strings (UTC dates carry no clock-change surprises).
const addDays = (day: string, n: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export const daysInRange = (from: string, to: string) =>
  Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS) + 1;
const monthsInRange = (from: string, to: string) => {
  const months: string[] = [];
  for (let m = from.slice(0, 7); m <= to.slice(0, 7);) {
    months.push(m);
    const [y, mo] = m.split("-").map(Number);
    m = mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, "0")}`;
  }
  return months;
};

type Totals = {
  orders: number;
  revenue: number;
  productRevenue: number;
  deliveryFees: number;
  units: number;
};
type ProductRow = {
  _id: unknown;
  name: string;
  unit: string;
  sku: string | null;
  units: number;
  revenue: number;
  costedUnits: number;
  costedRevenue: number;
  costOfGoods: number;
};
const EMPTY: Totals = { orders: 0, revenue: 0, productRevenue: 0, deliveryFees: 0, units: 0 };
const average = (revenue: number, orders: number) =>
  orders > 0 ? Math.round(revenue / orders) : null;

export const getSalesAnalytics = async ({ from, to }: AnalyticsQuery) => {
  const days = daysInRange(from, to);
  const previousFrom = addDays(from, -days);
  const previousTo = addDays(from, -1);
  const start = maltaMidnight(from);
  const end = maltaMidnight(addDays(to, 1));
  const previousStart = maltaMidnight(previousFrom);

  const [[facets], [pending], [cancelled]] = await Promise.all([
    OrderModel.aggregate<{
      totals: (Totals & { _id: boolean })[];
      daily: { _id: { current: boolean; day: string }; revenue: number; orders: number }[];
      monthly: { _id: string; revenue: number; orders: number; units: number }[];
      products: ProductRow[];
    }>([
      {
        $match: {
          status: "delivered",
          paymentStatus: { $ne: "refunded" },
          createdAt: { $lt: end },
        },
      },
      {
        $addFields: {
          deliveredAt: {
            $max: {
              $map: {
                input: {
                  $filter: {
                    input: "$statusHistory",
                    as: "h",
                    cond: { $eq: ["$$h.status", "delivered"] },
                  },
                },
                as: "h",
                in: "$$h.at",
              },
            },
          },
        },
      },
      { $match: { deliveredAt: { $gte: previousStart, $lt: end } } },
      {
        $addFields: {
          current: { $gte: ["$deliveredAt", start] },
          day: { $dateToString: { format: "%Y-%m-%d", date: "$deliveredAt", timezone: TIMEZONE } },
          month: { $dateToString: { format: "%Y-%m", date: "$deliveredAt", timezone: TIMEZONE } },
          units: { $sum: "$items.qty" },
        },
      },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: "$current",
                orders: { $sum: 1 },
                revenue: { $sum: "$total" },
                productRevenue: { $sum: "$subtotal" },
                deliveryFees: { $sum: "$deliveryFee" },
                units: { $sum: "$units" },
              },
            },
          ],
          daily: [
            {
              $group: {
                _id: { current: "$current", day: "$day" },
                revenue: { $sum: "$total" },
                orders: { $sum: 1 },
              },
            },
          ],
          monthly: [
            { $match: { current: true } },
            {
              $group: {
                _id: "$month",
                revenue: { $sum: "$total" },
                orders: { $sum: 1 },
                units: { $sum: "$units" },
              },
            },
          ],
          products: [
            { $match: { current: true } },
            { $sort: { deliveredAt: 1, _id: 1 } }, // so the latest name and unit win below
            { $unwind: "$items" },
            {
              $addFields: {
                lineRevenue: { $multiply: ["$items.priceSnapshot", "$items.qty"] },
                hasCost: { $isNumber: "$items.costSnapshot" },
              },
            },
            {
              $group: {
                _id: "$items.productId",
                name: { $last: "$items.nameSnapshot" },
                unit: { $last: "$items.unitSnapshot" },
                sku: { $max: "$items.skuSnapshot" },
                units: { $sum: "$items.qty" },
                revenue: { $sum: "$lineRevenue" },
                costedUnits: { $sum: { $cond: ["$hasCost", "$items.qty", 0] } },
                costedRevenue: { $sum: { $cond: ["$hasCost", "$lineRevenue", 0] } },
                costOfGoods: {
                  $sum: {
                    $cond: ["$hasCost", { $multiply: ["$items.costSnapshot", "$items.qty"] }, 0],
                  },
                },
              },
            },
          ],
        },
      },
    ]),
    OrderModel.aggregate<{ orders: number; value: number }>([
      { $match: { status: { $in: OPEN_STATUSES }, createdAt: { $gte: start, $lt: end } } },
      { $group: { _id: null, orders: { $sum: 1 }, value: { $sum: "$total" } } },
    ]),
    OrderModel.aggregate<{ orders: number; value: number }>([
      { $match: { status: "cancelled", createdAt: { $gte: start, $lt: end } } },
      { $group: { _id: null, orders: { $sum: 1 }, value: { $sum: "$total" } } },
    ]),
  ]);

  const current = facets.totals.find((t) => t._id === true) ?? EMPTY;
  const previous = facets.totals.find((t) => t._id === false) ?? EMPTY;
  const dailyByKey = new Map(facets.daily.map((d) => [`${d._id.current}|${d._id.day}`, d]));
  const monthlyByKey = new Map(facets.monthly.map((m) => [m._id, m]));

  const products = facets.products
    .map((p) => ({
      productId: String(p._id),
      name: p.name,
      unit: p.unit,
      sku: p.sku ?? null,
      units: p.units,
      revenue: p.revenue,
      costedUnits: p.costedUnits,
      costedRevenue: p.costedRevenue,
      costOfGoods: p.costedUnits > 0 ? p.costOfGoods : null,
      grossProfit: p.costedUnits > 0 ? p.costedRevenue - p.costOfGoods : null,
    }))
    .sort((a, b) => b.units - a.units || b.revenue - a.revenue || a.name.localeCompare(b.name));
  const costed = products.filter((p) => p.costedUnits > 0);
  const costOfGoods = costed.length
    ? costed.reduce((sum, p) => sum + (p.costOfGoods ?? 0), 0)
    : null;
  const costedRevenue = costed.reduce((sum, p) => sum + p.costedRevenue, 0);

  return {
    range: { from, to, days, timezone: TIMEZONE },
    previousRange: { from: previousFrom, to: previousTo, days },
    summary: {
      revenue: current.revenue,
      productRevenue: current.productRevenue,
      deliveryFees: current.deliveryFees,
      deliveredOrders: current.orders,
      unitsSold: current.units,
      averageOrderValue: average(current.revenue, current.orders),
      costedRevenue,
      costOfGoods,
      grossProfit: costOfGoods === null ? null : costedRevenue - costOfGoods,
    },
    previous: {
      revenue: previous.revenue,
      productRevenue: previous.productRevenue,
      deliveryFees: previous.deliveryFees,
      deliveredOrders: previous.orders,
      unitsSold: previous.units,
      averageOrderValue: average(previous.revenue, previous.orders),
    },
    pending: { orders: pending?.orders ?? 0, value: pending?.value ?? 0 },
    cancelled: { orders: cancelled?.orders ?? 0, value: cancelled?.value ?? 0 },
    daily: Array.from({ length: days }, (_, i) => {
      const date = addDays(from, i);
      const day = dailyByKey.get(`true|${date}`);
      return {
        date,
        revenue: day?.revenue ?? 0,
        deliveredOrders: day?.orders ?? 0,
        previousRevenue: dailyByKey.get(`false|${addDays(previousFrom, i)}`)?.revenue ?? 0,
      };
    }),
    monthly: monthsInRange(from, to).map((month) => {
      const m = monthlyByKey.get(month);
      return {
        month,
        revenue: m?.revenue ?? 0,
        deliveredOrders: m?.orders ?? 0,
        unitsSold: m?.units ?? 0,
      };
    }),
    products,
  };
};
