"use client";

// My Orders: GET /orders/mine (paginated, newest first). Each order opens its own page, /orders/[id].
// The backend only ever returns the logged-in customer's own orders; another customer's order is a 404.
// There's no status filter on the backend, so the old client-side filter was removed.

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, CalendarDays, ChevronRight, LogIn, Package, RefreshCw, ShoppingBag } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { formatPrice } from "@/lib/money";
import {
  formatDateTime,
  formatDeliveryDate,
  PAYMENT_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
} from "@/lib/order-display";
import { listMyOrders } from "@/services/order.services";
import type { Pagination } from "@/types/api";
import type { OrderSummary } from "@/types/order";

const PAGE_SIZE = 10;

export default function MyOrdersPage() {
  const { user, isLoading: authLoading } = useAuth();

  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  // The last finished request and what it asked for; loading while the current key differs.
  const [result, setResult] = useState<{
    key: string;
    orders: OrderSummary[];
    pagination: Pagination | null;
    error: string;
  } | null>(null);

  const requestKey = `${user?.id ?? ""}|${page}|${reloadKey}`;

  useEffect(() => {
    if (authLoading || !user) return;
    const controller = new AbortController();
    listMyOrders(page, PAGE_SIZE, controller.signal)
      .then((data) => setResult({ key: requestKey, orders: data.items, pagination: data.pagination, error: "" }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setResult({
          key: requestKey,
          orders: [],
          pagination: null,
          error: apiErrorMessage(err, "We couldn't load your orders."),
        });
      });
    return () => controller.abort();
  }, [authLoading, user, page, requestKey]);

  const loading = result?.key !== requestKey;
  const orders = result?.orders ?? []; // the previous page stays visible (dimmed) while the next loads
  const pagination = result?.pagination ?? null;
  const error = loading ? "" : (result?.error ?? "");

  if (authLoading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FBF7EF]">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-green-700" />
      </main>
    );
  }

  const totalPages = pagination?.totalPages ?? 0;

  return (
    <main className="min-h-screen bg-[#FBF7EF]">
      <section className="bg-[#1F1A14] px-5 py-12 text-white sm:px-8 sm:py-14">
        <div className="mx-auto max-w-7xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-[#35C477]">Your shopping activity</p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            My Orders<span className="text-[#35C477]">.</span>
          </h1>
          <p className="mt-3 text-sm text-gray-400">View and track all your Malta purchases.</p>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-5 py-10 sm:px-8 lg:py-14">
        {!user ? (
          <div className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-gray-100 bg-white px-6 py-16 text-center shadow-sm">
            <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#35C477]/10 text-green-700">
              <LogIn size={34} />
            </div>
            <h2 className="text-2xl font-bold text-[#1F1A14]">Log in to see your orders</h2>
            <p className="mt-3 text-sm leading-7 text-gray-600">Your orders are linked to your account.</p>
            <Link
              href="/login?next=/orders"
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#1F1A14] px-7 py-4 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              Log In
              <ArrowRight size={16} />
            </Link>
          </div>
        ) : error ? (
          <div
            role="alert"
            className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-red-100 bg-white px-6 py-16 text-center"
          >
            <h2 className="text-2xl font-bold text-[#1F1A14]">Orders couldn&apos;t load</h2>
            <p className="mt-3 text-sm text-gray-600">{error}</p>
            <button
              type="button"
              onClick={() => setReloadKey((key) => key + 1)}
              className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#1F1A14] px-7 py-4 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              <RefreshCw size={16} /> Try Again
            </button>
          </div>
        ) : loading && orders.length === 0 ? (
          <div className="space-y-4" aria-busy="true">
            {Array.from({ length: 3 }, (_, index) => (
              <div key={index} className="h-40 animate-pulse rounded-2xl bg-gray-100" />
            ))}
            <span className="sr-only">Loading your orders...</span>
          </div>
        ) : orders.length === 0 ? (
          <EmptyOrders />
        ) : (
          <>
            <p className="mb-6 text-sm text-gray-600">
              {pagination?.total ?? orders.length} {(pagination?.total ?? 0) === 1 ? "order" : "orders"}
            </p>
            <div className={`space-y-5 ${loading ? "opacity-60" : ""}`}>
              {orders.map((order) => (
                <OrderCard key={order._id} order={order} />
              ))}
            </div>

            {totalPages > 1 && (
              <nav aria-label="Order pages" className="mt-10 flex items-center justify-center gap-3">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() => setPage(page - 1)}
                  className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm transition hover:border-green-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Previous
                </button>
                <span className="text-sm text-gray-600">
                  Page {page} of {totalPages}
                </span>
                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() => setPage(page + 1)}
                  className="rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm transition hover:border-green-700 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next
                </button>
              </nav>
            )}
          </>
        )}
      </section>
    </main>
  );
}

function OrderCard({ order }: { order: OrderSummary }) {
  return (
    <article className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
      <div className="p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-gray-600">Order Number</p>
            <h2 className="mt-1 text-lg font-bold text-[#1F1A14]">{order.orderNumber}</h2>
            <p className="mt-2 flex items-center gap-2 text-xs text-gray-600">
              <CalendarDays size={14} />
              {formatDateTime(order.createdAt)}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex items-center gap-2 rounded-full px-3 py-2 text-xs font-bold ${STATUS_STYLES[order.status]}`}>
              {STATUS_LABELS[order.status]}
            </span>
            <p className="text-lg font-bold text-green-700">{formatPrice(order.total)}</p>
          </div>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 pt-5">
          <div className="flex flex-wrap items-center gap-2 text-xs text-gray-600">
            <ShoppingBag size={15} />
            Cash on Delivery
            <span className="text-gray-300">|</span>
            {PAYMENT_LABELS[order.paymentStatus]}
            {order.estimatedDeliveryDate && order.status !== "delivered" && order.status !== "cancelled" && (
              <>
                <span className="text-gray-300">|</span>
                Estimated delivery {formatDeliveryDate(order.estimatedDeliveryDate)}
              </>
            )}
          </div>
          <Link
            href={`/orders/${order._id}`}
            className="inline-flex items-center gap-1.5 rounded-lg text-sm font-semibold text-green-700 transition hover:text-[#1F1A14]"
          >
            View order<span className="sr-only"> {order.orderNumber}</span>
            <ChevronRight size={17} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </article>
  );
}

function EmptyOrders() {
  return (
    <div className="mx-auto flex max-w-xl flex-col items-center rounded-3xl border border-gray-100 bg-white px-6 py-16 text-center shadow-sm">
      <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#35C477]/10 text-green-700">
        <Package size={34} />
      </div>
      <h2 className="text-2xl font-bold text-[#1F1A14]">No orders yet</h2>
      <p className="mt-3 text-sm leading-7 text-gray-600">When you place an order, you can follow it here.</p>
      <Link
        href="/products"
        className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#1F1A14] px-7 py-4 text-sm font-semibold text-white transition hover:bg-green-800"
      >
        <ShoppingBag size={17} />
        Start Shopping
        <ArrowRight size={16} />
      </Link>
    </div>
  );
}
