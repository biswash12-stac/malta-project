"use client";

// Sales & Analytics: GET /admin/analytics (admin only on the server; backend/API.md → Admin analytics).
// Every figure follows the selected Malta date range. Revenue is earned on delivery; pending and
// cancelled orders are shown apart and never counted as revenue. Gross profit appears only for order
// lines that carry a purchase-cost snapshot; otherwise it reads "unavailable", never zero.

import { useEffect, useState } from "react";
import { RefreshCw } from "lucide-react";

import { MonthColumns, RankedBars, TrendChart } from "@/components/admin/analytics/Charts";
import TableScroll from "@/components/admin/TableScroll";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { customRangeProblem, maltaToday, PRESET_LABELS, presetRange, type AnalyticsPreset, type DayRange } from "@/lib/analytics-range";
import { formatPrice } from "@/lib/money";
import { getSalesAnalytics } from "@/services/admin.services";
import type { SalesAnalytics } from "@/types/analytics";

const PRESETS = Object.keys(PRESET_LABELS) as AnalyticsPreset[];
const dayLabel = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone: "UTC" });
const monthLabel = new Intl.DateTimeFormat("en-GB", { month: "short", year: "numeric", timeZone: "UTC" });
const longDay = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const asDate = (day: string) => new Date(`${day}T12:00:00Z`);
const tick = (cents: number) => (cents >= 100_000 ? `€${(cents / 100_000).toFixed(cents % 100_000 ? 1 : 0)}K` : `€${Math.round(cents / 100)}`);
const percent = (part: number, whole: number) => `${Math.round((part / whole) * 100)}%`;

function change(current: number, previous: number) {
  if (previous === 0) return current === 0 ? "No change from the previous period" : "No sales in the previous period";
  const pct = ((current - previous) / previous) * 100;
  const sign = pct > 0 ? "+" : pct < 0 ? "−" : "";
  return `${sign}${Math.abs(pct).toFixed(1)}% vs the previous period`;
}

function Card({ title, value, detail }: { title: string; value: string; detail?: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
      <p className="text-sm text-gray-600">{title}</p>
      <p className="mt-2 text-2xl font-bold tabular-nums text-gray-900">{value}</p>
      {detail && <p className="mt-1 text-xs leading-5 text-gray-600">{detail}</p>}
    </div>
  );
}

function Panel({ title, children, note }: { title: string; children: React.ReactNode; note?: string }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 sm:p-5">
      <h2 className="font-semibold text-gray-900">{title}</h2>
      {note && <p className="mt-1 text-xs text-gray-600">{note}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function AdminAnalyticsPage() {
  const { user, isLoading } = useAuth();
  const isAdmin = !isLoading && user?.role === "admin";

  const [preset, setPreset] = useState<AnalyticsPreset | "custom">("this-month");
  const [range, setRange] = useState<DayRange>(() => presetRange("this-month", maltaToday()));
  const [customFrom, setCustomFrom] = useState("");
  const [customTo, setCustomTo] = useState("");
  const [customError, setCustomError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [result, setResult] = useState<{ key: string; data: SalesAnalytics | null; error: string } | null>(null);
  const requestKey = `${range.from}|${range.to}|${reloadKey}`;

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    getSalesAnalytics(range.from, range.to, controller.signal)
      .then((data) => setResult({ key: requestKey, data, error: "" }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setResult({ key: requestKey, data: null, error: apiErrorMessage(err, "We couldn't load the sales figures.") });
      });
    return () => controller.abort();
  }, [isAdmin, range.from, range.to, requestKey]);

  const loading = result?.key !== requestKey;
  const data = result?.data ?? null;

  if (!isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading sales figures...</p>
      </div>
    );
  }

  const s = data?.summary;
  const rangeText = data ? `${longDay.format(asDate(data.range.from))} – ${longDay.format(asDate(data.range.to))}` : "";
  const previousText = data ? `${longDay.format(asDate(data.previousRange.from))} – ${longDay.format(asDate(data.previousRange.to))}` : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-gray-900">Sales &amp; Analytics</h1>
        <p className="mt-1 text-sm text-gray-600">Delivered sales, best sellers and gross profit, in Malta time.</p>
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Date range">
          {PRESETS.map((p) => (
            <button
              key={p}
              type="button"
              aria-pressed={preset === p}
              onClick={() => {
                setPreset(p);
                setCustomError("");
                setRange(presetRange(p, maltaToday()));
              }}
              className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${preset === p ? "bg-gray-900 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"}`}
            >
              {PRESET_LABELS[p]}
            </button>
          ))}
          <button
            type="button"
            aria-pressed={preset === "custom"}
            onClick={() => setPreset("custom")}
            className={`rounded-lg px-3.5 py-2 text-sm font-semibold transition ${preset === "custom" ? "bg-gray-900 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"}`}
          >
            Custom range
          </button>
        </div>
        {preset === "custom" && (
          <form
            className="mt-3 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              const problem = customRangeProblem(customFrom, customTo);
              setCustomError(problem ?? "");
              if (!problem) setRange({ from: customFrom, to: customTo });
            }}
          >
            <label className="text-sm text-gray-700">
              <span className="mb-1 block">From</span>
              <input type="date" value={customFrom} onChange={(e) => setCustomFrom(e.target.value)} className="rounded-lg border border-gray-500 px-3 py-2 text-sm" />
            </label>
            <label className="text-sm text-gray-700">
              <span className="mb-1 block">To</span>
              <input type="date" value={customTo} onChange={(e) => setCustomTo(e.target.value)} className="rounded-lg border border-gray-500 px-3 py-2 text-sm" />
            </label>
            <button type="submit" className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-green-800">
              Show range
            </button>
            {customError && (
              <p role="alert" className="w-full text-sm text-red-700">
                {customError}
              </p>
            )}
          </form>
        )}
        <p className="mt-3 text-xs text-gray-600" aria-live="polite">
          {loading ? "Loading..." : data ? `${rangeText} · compared with ${previousText}` : ""}
        </p>
      </div>

      {!loading && result?.error && (
        <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {result.error}{" "}
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="ml-2 inline-flex items-center gap-1 font-semibold underline">
            <RefreshCw size={14} aria-hidden="true" /> Try again
          </button>
        </div>
      )}

      {data && s && (
        <div className={`space-y-6 ${loading ? "opacity-60" : ""}`}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
            <Card title="Revenue (delivered)" value={formatPrice(s.revenue)} detail={change(s.revenue, data.previous.revenue)} />
            <Card title="Delivered orders" value={String(s.deliveredOrders)} detail={`${data.previous.deliveredOrders} in the previous period`} />
            <Card title="Products sold" value={String(s.unitsSold)} detail="Units in delivered orders" />
            <Card
              title="Average order value"
              value={s.averageOrderValue === null ? "Unavailable" : formatPrice(s.averageOrderValue)}
              detail={s.averageOrderValue === null ? "No delivered orders in this range" : "Revenue ÷ delivered orders"}
            />
            <Card
              title="Gross profit"
              value={s.grossProfit === null ? "Unavailable" : formatPrice(s.grossProfit)}
              detail={
                s.grossProfit === null
                  ? "No purchase cost was recorded for these sales"
                  : `On ${formatPrice(s.costedRevenue)} of ${formatPrice(s.productRevenue)} product sales with a recorded cost (${percent(s.costedRevenue, s.productRevenue)})`
              }
            />
          </div>

          <div className="grid gap-3 text-sm sm:grid-cols-3">
            <p className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-gray-700">
              Product sales <strong className="tabular-nums text-gray-900">{formatPrice(s.productRevenue)}</strong> · Delivery fees{" "}
              <strong className="tabular-nums text-gray-900">{formatPrice(s.deliveryFees)}</strong>
            </p>
            <p className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-gray-700">
              Pending, not yet revenue: <strong className="tabular-nums text-gray-900">{data.pending.orders}</strong> orders,{" "}
              <strong className="tabular-nums text-gray-900">{formatPrice(data.pending.value)}</strong>
            </p>
            <p className="rounded-lg border border-gray-200 bg-white px-4 py-3 text-gray-700">
              Cancelled: <strong className="tabular-nums text-gray-900">{data.cancelled.orders}</strong> orders,{" "}
              <strong className="tabular-nums text-gray-900">{formatPrice(data.cancelled.value)}</strong> (not counted)
            </p>
          </div>

          <Panel title="Daily revenue" note="Delivered orders by delivery day, against the same day of the previous period.">
            <TrendChart
              points={data.daily.map((d) => ({ label: dayLabel.format(asDate(d.date)), value: d.revenue, previous: d.previousRevenue }))}
              format={formatPrice}
              formatTick={tick}
              label={`Daily revenue, ${rangeText}, with the previous period`}
              currentName="This period"
              previousName="Previous period"
            />
            <details className="mt-3 text-sm">
              <summary className="cursor-pointer font-medium text-green-700">Show as a table</summary>
              <TableScroll label="Daily revenue table">
                <table className="mt-2 w-full min-w-[420px] text-left text-sm">
                  <thead className="text-xs uppercase text-gray-600">
                    <tr>
                      <th className="py-2 pr-4">Day</th>
                      <th className="py-2 pr-4 text-right">Revenue</th>
                      <th className="py-2 pr-4 text-right">Orders</th>
                      <th className="py-2 text-right">Previous period</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.daily.map((d) => (
                      <tr key={d.date}>
                        <td className="py-1.5 pr-4">{longDay.format(asDate(d.date))}</td>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{formatPrice(d.revenue)}</td>
                        <td className="py-1.5 pr-4 text-right tabular-nums">{d.deliveredOrders}</td>
                        <td className="py-1.5 text-right tabular-nums">{formatPrice(d.previousRevenue)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            </details>
          </Panel>

          <div className="grid gap-6 lg:grid-cols-2">
            <Panel title="Monthly revenue">
              <MonthColumns
                months={data.monthly.map((m) => ({
                  label: monthLabel.format(asDate(`${m.month}-15`)),
                  value: m.revenue,
                  detail: `${m.deliveredOrders} orders, ${m.unitsSold} units`,
                }))}
                format={formatPrice}
              />
              <div className="mt-2 flex justify-between text-xs text-gray-600">
                <span>{data.monthly[0] && monthLabel.format(asDate(`${data.monthly[0].month}-15`))}</span>
                <span>{data.monthly.length > 1 && monthLabel.format(asDate(`${data.monthly.at(-1)!.month}-15`))}</span>
              </div>
            </Panel>
            <Panel title="Top 10 best sellers" note="By units sold in delivered orders.">
              {data.products.length === 0 ? (
                <p className="text-sm text-gray-600">No delivered sales in this range.</p>
              ) : (
                <RankedBars rows={data.products.slice(0, 10).map((p) => ({ label: p.name, value: p.units, display: `${p.units} units` }))} />
              )}
            </Panel>
          </div>

          <Panel title="Sales by product" note="Prices as each order charged them, offers included. Cost of goods and gross profit only where a purchase cost was recorded at checkout.">
            {data.products.length === 0 ? (
              <p className="text-sm text-gray-600">No delivered sales in this range.</p>
            ) : (
              <TableScroll label="Sales by product">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="bg-gray-50 text-xs uppercase text-gray-600">
                    <tr>
                      <th className="px-3 py-3">Product</th>
                      <th className="px-3 py-3 text-right">Units sold</th>
                      <th className="px-3 py-3 text-right">Sales revenue</th>
                      <th className="px-3 py-3 text-right">Cost of goods</th>
                      <th className="px-3 py-3 text-right">Gross profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {data.products.map((p) => (
                      <tr key={p.productId}>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-gray-900">{p.name}</p>
                          <p className="text-xs text-gray-600">
                            {p.unit}
                            {p.sku && <span className="ml-2 font-mono">{p.sku}</span>}
                          </p>
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{p.units}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{formatPrice(p.revenue)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {p.costOfGoods === null ? <span className="text-gray-600">Unavailable</span> : formatPrice(p.costOfGoods)}
                          {p.costOfGoods !== null && p.costedUnits < p.units && <p className="text-xs text-gray-600">{p.costedUnits} of {p.units} units</p>}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {p.grossProfit === null ? <span className="text-gray-600">Unavailable</span> : formatPrice(p.grossProfit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </TableScroll>
            )}
          </Panel>

          <section className="rounded-xl border border-gray-200 bg-white p-4 text-sm leading-6 text-gray-700 sm:p-5">
            <h2 className="font-semibold text-gray-900">How these figures are calculated</h2>
            <ul className="mt-2 list-disc space-y-1 pl-5">
              <li>Revenue is what customers paid for delivered orders: product prices as charged (offers included) plus delivery fees. Each order counts on the day it was delivered, in Malta time.</li>
              <li>Pending, confirmed, packed and out-for-delivery orders are not revenue yet; cancelled orders never are.</li>
              <li>Gross profit is product sales minus their purchase cost, only for order lines with a cost recorded at checkout. Delivery fees are not included, and no operating costs are recorded, so this is not net profit.</li>
              <li>The previous period is the same number of days immediately before the selected range.</li>
            </ul>
          </section>
        </div>
      )}
    </div>
  );
}
