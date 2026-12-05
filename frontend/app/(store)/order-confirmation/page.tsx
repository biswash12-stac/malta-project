"use client";

// Shown after checkout: GET /orders/:id (the customer's own orders only). Every figure here is
// the backend's, so it shows what will really be charged.

import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Phone,
  ShoppingBag,
  StickyNote,
  Truck,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { formatPrice } from "@/lib/money";
import { formatDateTime, STATUS_DESCRIPTIONS, STATUS_LABELS, STATUS_STYLES } from "@/lib/order-display";
import { getMyOrder } from "@/services/order.services";
import type { CustomerOrder } from "@/types/order";
import { SITE_NAME } from "@/lib/site";

type LoadState = { status: "loading" } | { status: "ready"; order: CustomerOrder } | { status: "missing" | "error"; message: string };

function OrderConfirmationContent() {
  const orderId = useSearchParams().get("order") ?? "";
  const { user, isLoading } = useAuth();
  const [fetched, setState] = useState<LoadState>({ status: "loading" });
  const canLoad = !isLoading && user !== null && /^[0-9a-f]{24}$/.test(orderId);
  // Without a login or a valid id there's nothing to fetch: show "not found" straight away.
  const state: LoadState =
    !isLoading && !canLoad
      ? { status: "missing", message: "We couldn't find this order. Please check your order link." }
      : fetched;

  useEffect(() => {
    if (!canLoad) return;
    const controller = new AbortController();
    getMyOrder(orderId, controller.signal)
      .then((order) => setState({ status: "ready", order }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setState(
          err instanceof ApiError && (err.status === 404 || err.status === 400)
            ? { status: "missing", message: "We couldn't find this order. Please check your order link." }
            : { status: "error", message: apiErrorMessage(err, "We couldn't load your order.") }
        );
      });
    return () => controller.abort();
  }, [orderId, canLoad]);

  if (state.status === "loading") return <OrderConfirmationFallback />;

  if (state.status !== "ready") {
    return (
      <main className="min-h-screen bg-[#FBF7EF] px-5 py-12 sm:px-8 sm:py-16">
        <div className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center text-center">
          <div className="mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-red-50 text-red-700">
            <Package size={36} />
          </div>
          <h1 className="text-2xl font-bold text-[#1F1A14]">
            {state.status === "missing" ? "Order Not Found" : "Order couldn't load"}
          </h1>
          <p className="mt-3 max-w-md text-sm leading-6 text-gray-600">{state.message}</p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/orders"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-3.5 text-sm font-semibold text-[#1F1A14] transition hover:border-green-700"
            >
              My Orders
            </Link>
            <Link
              href="/products"
              className="inline-flex items-center gap-2 rounded-xl bg-[#1F1A14] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              Continue Shopping
              <ArrowRight size={17} />
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const { order } = state;

  return (
    <main className="min-h-screen bg-[#FBF7EF] px-5 py-12 sm:px-8 sm:py-16">
      <div className="mx-auto max-w-3xl">
        <div className="text-center">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#35C477]/10 text-green-700">
            <CheckCircle2 size={45} strokeWidth={1.8} />
          </div>
          <p className="mt-6 text-xs font-bold uppercase tracking-[0.25em] text-green-700">Order successfully placed</p>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-[#1F1A14] sm:text-4xl">
            Thank You for Your Order!
          </h1>
          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-gray-600">
            Your order has been received. We&apos;ll prepare your items and you can follow its progress in My Orders.
          </p>
        </div>

        <section className="mt-10 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-gray-600">Order Number</p>
              <h2 className="mt-2 text-2xl font-bold text-[#1F1A14]">{order.orderNumber}</h2>
              <p className="mt-2 text-xs text-gray-600">Placed on {formatDateTime(order.createdAt)}</p>
            </div>
            <div className={`w-fit rounded-full px-4 py-2 text-xs font-bold ${STATUS_STYLES[order.status]}`}>
              {STATUS_LABELS[order.status]}
            </div>
          </div>

          <div className="my-7 border-t border-gray-100" />

          <div className="grid gap-5 sm:grid-cols-2">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-yellow-50 p-3 text-yellow-700">
                <Clock size={20} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1F1A14]">Order Status</p>
                <p className="mt-1 text-xs text-gray-600">{STATUS_DESCRIPTIONS[order.status]}</p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-[#35C477]/10 p-3 text-green-700">
                <Truck size={20} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1F1A14]">Payment Method</p>
                <p className="mt-1 text-xs text-gray-600">Cash on Delivery</p>
              </div>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-bold text-[#1F1A14]">Order Summary</h2>
          <div className="mt-6 space-y-5">
            {order.items.map((item) => (
              <div key={item.productId} className="flex items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="line-clamp-2 text-sm font-semibold text-[#1F1A14]">{item.nameSnapshot}</p>
                  <p className="mt-1 text-xs text-gray-600">
                    {item.qty} × {formatPrice(item.priceSnapshot)} · {item.unitSnapshot}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-bold text-[#1F1A14]">{formatPrice(item.priceSnapshot * item.qty)}</p>
              </div>
            ))}
          </div>

          <div className="mt-7 space-y-4 border-t border-gray-100 pt-6 text-sm">
            <div className="flex justify-between">
              <span className="text-gray-600">Subtotal</span>
              <span className="font-semibold">{formatPrice(order.subtotal)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-600">Delivery</span>
              <span className="font-semibold">{order.deliveryFee === 0 ? "Free" : formatPrice(order.deliveryFee)}</span>
            </div>
            <div className="flex justify-between border-t border-gray-100 pt-5">
              <span className="font-bold text-[#1F1A14]">Total Amount</span>
              <span className="text-xl font-bold text-green-700">{formatPrice(order.total)}</span>
            </div>
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-gray-100 bg-white p-6 shadow-sm sm:p-8">
          <h2 className="text-lg font-bold text-[#1F1A14]">Delivery Details</h2>
          <div className="mt-6 space-y-5">
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-gray-50 p-3 text-gray-600">
                <MapPin size={19} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1F1A14]">{order.delivery.name}</p>
                <p className="mt-1 whitespace-pre-line text-sm leading-6 text-gray-600">
                  {order.delivery.address}
                  <br />
                  {order.delivery.locality}
                </p>
              </div>
            </div>
            <div className="flex items-start gap-3">
              <div className="rounded-xl bg-gray-50 p-3 text-gray-600">
                <Phone size={19} />
              </div>
              <div>
                <p className="text-sm font-semibold text-[#1F1A14]">Phone Number</p>
                <p className="mt-1 text-sm text-gray-600">{order.delivery.phone}</p>
              </div>
            </div>
            {order.delivery.note && (
              <div className="flex items-start gap-3">
                <div className="rounded-xl bg-gray-50 p-3 text-gray-600">
                  <StickyNote size={19} />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#1F1A14]">Notes for delivery</p>
                  <p className="mt-1 whitespace-pre-line text-sm leading-6 text-gray-600">{order.delivery.note}</p>
                </div>
              </div>
            )}
          </div>
        </section>

        <section className="mt-6 rounded-2xl border border-[#35C477]/20 bg-[#35C477]/5 p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <CheckCircle2 size={21} className="mt-0.5 shrink-0 text-green-700" />
            <div>
              <h3 className="text-sm font-bold text-[#1F1A14]">Cash on Delivery</h3>
              <p className="mt-1 text-xs leading-6 text-gray-600">
                Please prepare {formatPrice(order.total)} in cash. You can pay when your order is delivered.
              </p>
            </div>
          </div>
        </section>

        <div className="mt-8 flex flex-col gap-3 sm:flex-row">
          <Link
            href="/products"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-[#1F1A14] px-6 py-4 text-sm font-bold text-white transition hover:bg-green-800"
          >
            <ShoppingBag size={17} />
            Continue Shopping
          </Link>
          <Link
            href="/orders"
            className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-4 text-sm font-bold text-[#1F1A14] transition hover:border-green-700 hover:text-green-800"
          >
            View My Orders
            <ArrowRight size={17} />
          </Link>
        </div>

        <p className="mt-8 text-center text-xs leading-6 text-gray-600">
          Thank you for shopping with {SITE_NAME}. We appreciate your trust!
        </p>
      </div>
    </main>
  );
}

function OrderConfirmationFallback() {
  return (
    <main className="flex min-h-[70vh] items-center justify-center bg-[#FBF7EF]">
      <div className="text-center">
        <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-green-700" />
        <p className="mt-4 text-sm text-gray-600">Loading your order...</p>
      </div>
    </main>
  );
}

export default function OrderConfirmationPage() {
  return (
    <Suspense fallback={<OrderConfirmationFallback />}>
      <OrderConfirmationContent />
    </Suspense>
  );
}
