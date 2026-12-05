// GET /admin/analytics (backend/API.md → Admin analytics). Money in integer cents. null means
// "unavailable" (no orders for an average; no recorded purchase cost for profit), never zero.

export type AnalyticsTotals = {
  revenue: number; // delivered orders' totals: product lines as charged (offers included) + delivery fees
  productRevenue: number;
  deliveryFees: number;
  deliveredOrders: number;
  unitsSold: number;
  averageOrderValue: number | null;
};

export type SalesAnalytics = {
  range: { from: string; to: string; days: number; timezone: string };
  previousRange: { from: string; to: string; days: number };
  summary: AnalyticsTotals & {
    costedRevenue: number; // product revenue on lines that carry a purchase-cost snapshot
    costOfGoods: number | null;
    grossProfit: number | null;
  };
  previous: AnalyticsTotals;
  pending: { orders: number; value: number }; // open orders placed in the range (not revenue)
  cancelled: { orders: number; value: number };
  daily: { date: string; revenue: number; deliveredOrders: number; previousRevenue: number }[];
  monthly: { month: string; revenue: number; deliveredOrders: number; unitsSold: number }[];
  products: {
    productId: string;
    name: string;
    unit: string;
    sku: string | null;
    units: number;
    revenue: number;
    costedUnits: number;
    costedRevenue: number;
    costOfGoods: number | null;
    grossProfit: number | null;
  }[];
};
