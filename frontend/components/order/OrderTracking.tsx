"use client";

// The customer's order page, laid out like one receipt: status and progress, what can still be
// changed, the items, the totals; the delivery details beside it (after it on phones).
// GET /orders/:id (own orders only; 404 otherwise), PATCH /orders/:id, POST /orders/:id/cancel
// (backend/API.md). The backend decides everything; after each change the page shows the order the
// backend returns.

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { ArrowLeft, Clock, Info, Minus, Pencil, Plus, RefreshCw, Trash2, Undo2 } from "lucide-react";

import CancelOrderDialog from "@/components/order/CancelOrderDialog";
import OrderProgress from "@/components/order/OrderProgress";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import { deliveryPreview, MINIMUM_ORDER } from "@/lib/delivery";
import { formatPrice } from "@/lib/money";
import { formatDateTime, formatDeliveryDate, PAYMENT_LABELS, STATUS_DESCRIPTIONS, STATUS_LABELS } from "@/lib/order-display";
import {
  changeWindowText,
  deliveryChange,
  draftFromOrder,
  draftSubtotal,
  itemsChange,
  minutesLeft,
  orderChangeErrorMessage,
  type DeliveryDraft,
  type DraftQuantities,
} from "@/lib/order-edit";
import { useNow } from "@/lib/use-now";
import { cancelMyOrder, editMyOrder, getMyOrder } from "@/services/order.services";
import type { CustomerOrder, OrderItem } from "@/types/order";

const timeOnly = new Intl.DateTimeFormat("en-MT", { hour: "2-digit", minute: "2-digit", timeZone: "Europe/Malta" });

// Shared control recipes, so every button on the page has the same height, radius and states.
const BUTTON_OUTLINE =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg border border-gray-400 bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";
const BUTTON_PRIMARY =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg bg-green-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-green-800 active:bg-green-900 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";
const BUTTON_QUIET_DANGER =
  "inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-lg px-3 text-sm font-semibold text-red-800 transition-colors hover:bg-red-50 active:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none";
const FIELD =
  "mt-1.5 w-full rounded-lg border border-gray-500 bg-white px-3 py-2 text-base text-ink outline-none transition-colors focus:border-green-700 focus:ring-4 focus:ring-green-700/15 motion-reduce:transition-none sm:text-sm";

type Notice = { kind: "success" | "error"; text: string } | null;

export default function OrderTracking({ orderId }: { orderId: string }) {
  const [order, setOrder] = useState<CustomerOrder | null>(null);
  const [loadError, setLoadError] = useState<{ notFound: boolean; text: string } | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState<Notice>(null);
  const [mode, setMode] = useState<"view" | "items" | "delivery">("view");
  const [busy, setBusy] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const now = useNow();

  useEffect(() => {
    const controller = new AbortController();
    getMyOrder(orderId, controller.signal)
      .then((loaded) => {
        setOrder(loaded);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        const notFound = err instanceof ApiError && err.status === 404;
        setLoadError({ notFound, text: apiErrorMessage(err, "We couldn't load this order.") });
      });
    return () => controller.abort();
  }, [orderId, reloadKey]);

  if (loadError) {
    return <LoadProblem notFound={loadError.notFound} text={loadError.text} onRetry={() => setReloadKey((k) => k + 1)} />;
  }
  if (!order) return <OrderSkeleton />;

  const left = now === 0 ? null : minutesLeft(order.editableUntil, now);
  const canChange = left !== null;
  const editingItems = mode === "items" && canChange;
  const editingDelivery = mode === "delivery" && canChange;

  // Every change goes through here: the backend's answer replaces the order on screen. If the order
  // can no longer be changed (time passed, or the shop confirmed it), reload it to show why.
  const run = async (action: () => Promise<CustomerOrder>, success: string) => {
    setBusy(true);
    setNotice(null);
    try {
      setOrder(await action());
      setMode("view");
      setNotice({ kind: "success", text: success });
      return true;
    } catch (err) {
      setNotice({ kind: "error", text: orderChangeErrorMessage(err) });
      if (err instanceof ApiError && err.code === "ORDER_NOT_EDITABLE") {
        setMode("view");
        setReloadKey((k) => k + 1);
      }
      return false;
    } finally {
      setBusy(false);
    }
  };

  const showEstimate = order.estimatedDeliveryDate && order.status !== "delivered" && order.status !== "cancelled";

  return (
    <main className="min-h-screen bg-canvas pb-16 text-ink">
      <div className="mx-auto max-w-5xl px-4 pt-6 sm:px-6 sm:pt-8 lg:px-8">
        <Link
          href="/orders"
          className="inline-flex h-10 items-center gap-1.5 bg-emerald-700 text-white font-medium px-3 py-1 rounded-lg pr-2 text-sm  transition-colors  motion-reduce:transition-none"
        >
          <ArrowLeft size={16} aria-hidden="true"  />
          My orders
        </Link>

        <header className="mt-2">
          <h1 className="min-w-0 wrap-break-words text-2xl font-semibold tracking-tight sm:text-3xl">{order.orderNumber}</h1>
          <dl className="mt-3 flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-gray-600">Placed</dt>
              <dd className="font-medium">{formatDateTime(order.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-gray-600">Total</dt>
              <dd className="font-medium tabular-nums">{formatPrice(order.total)}</dd>
            </div>
            <div>
              <dt className="text-gray-600">Payment</dt>
              <dd className="font-medium">Cash on delivery, {PAYMENT_LABELS[order.paymentStatus].toLowerCase()}</dd>
            </div>
          </dl>
        </header>

        <div aria-live="polite" className="mt-5 empty:hidden">
          {notice && (
            <p
              role={notice.kind === "error" ? "alert" : "status"}
              className={`rounded-lg border px-4 py-3 text-sm font-medium ${
                notice.kind === "error" ? "border-red-200 bg-red-50 text-red-900" : "border-green-200 bg-green-50 text-green-900"
              }`}
            >
              {notice.text}
            </p>
          )}
        </div>

        <div className="mt-6 grid items-start gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
          {/* The receipt sheet: edge to edge on phones, a bordered sheet from tablet width. */}
          <article aria-label={`Order ${order.orderNumber}`} className="-mx-4 divide-y divide-line border-y border-line bg-white sm:mx-0 sm:rounded-xl sm:border">
            <section aria-labelledby="status-heading" className="px-4 py-6 sm:px-6">
              <h2 id="status-heading" className="text-xl font-semibold sm:text-2xl">
                {STATUS_LABELS[order.status]}
              </h2>
              <p className="mt-1 text-sm text-gray-700">{STATUS_DESCRIPTIONS[order.status]}</p>
              {showEstimate && (
                <p className="mt-2 text-sm">
                  Estimated delivery <span className="font-semibold">{formatDeliveryDate(order.estimatedDeliveryDate as string)}</span>
                </p>
              )}
              <div className="mt-6">
                <OrderProgress status={order.status} history={order.statusHistory} />
              </div>
            </section>

            {canChange ? (
              <section aria-labelledby="change-heading" className="flex flex-col gap-4 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                <div className="flex gap-3">
                  <Clock size={18} className="mt-0.5 shrink-0 text-green-700" aria-hidden="true" />
                  <div>
                    <h2 id="change-heading" className="text-sm font-semibold">
                      You can change this order until{" "}
                      <time dateTime={order.editableUntil as string}>{timeOnly.format(new Date(order.editableUntil as string))}</time>
                    </h2>
                    <p className="text-sm text-gray-700">{changeWindowText(left)}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 sm:flex">
               <button
  type="button"
  onClick={() => setMode("items")}
  disabled={busy || mode !== "view"}
  className="inline-flex items-center bg-blue-600 justify-center gap-2 rounded-lg border border-blue-500  px-3.5 py-2 text-sm font-medium text-white shadow-sm transition-colors   focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50"
>
  <Pencil size={15} aria-hidden="true" />
  Edit items
</button>
                <button
  type="button"
  onClick={() => setCancelOpen(true)}
  disabled={busy}
  className="inline-flex w-full items-center justify-center rounded-lg bg-red-600 px-4 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition-colors hover:bg-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
>
  Cancel order
</button>
                </div>
              </section>
            ) : (
              <WhyLocked order={order} />
            )}

            {editingItems ? (
              <ItemsEditor
                order={order}
                busy={busy}
                onDiscard={() => setMode("view")}
                onSave={(items) => run(() => editMyOrder(order._id, { items }), "Your order has been updated.")}
                onCancelInstead={() => setCancelOpen(true)}
              />
            ) : (
              <>
                <ItemsList order={order} />
                <Totals order={order} />
              </>
            )}
          </article>

          <DeliveryDetails
            order={order}
            canChange={canChange}
            editing={editingDelivery}
            busy={busy}
            onEdit={() => setMode("delivery")}
            onDiscard={() => setMode("view")}
            onSave={(delivery) => run(() => editMyOrder(order._id, { delivery }), "Your delivery details have been updated.")}
          />
        </div>
      </div>

      <CancelOrderDialog
        open={cancelOpen}
        orderNumber={order.orderNumber}
        busy={busy}
        onClose={() => setCancelOpen(false)}
        onConfirm={async () => {
          await run(() => cancelMyOrder(order._id), "Your order has been cancelled.");
          setCancelOpen(false);
        }}
      />
    </main>
  );
}

function WhyLocked({ order }: { order: CustomerOrder }) {
  const text =
    order.status === "pending"
      ? "The 60 minutes for changing this order online have passed. The shop will confirm it soon."
      : order.status === "cancelled"
        ? "This order was cancelled. Nothing will be delivered or charged."
        : order.status === "delivered"
          ? null
          : "The shop has confirmed this order, so it can no longer be changed online.";
  if (!text) return null;
  return (
    <p className="flex gap-3 px-4 py-4 text-sm text-gray-700 sm:px-6">
      <Info size={18} className="mt-0.5 shrink-0 text-gray-600" aria-hidden="true" />
      {text}
    </p>
  );
}

// Orders carry no product images, so each line shows the first letter of its name: a deliberate
// stand-in that never pretends to be a photo.
function Initial({ name }: { name: string }) {
  const letter = /[\p{L}\p{N}]/u.exec(name)?.[0]?.toUpperCase() ?? "";
  return (
    <span
      aria-hidden="true"
      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-line bg-canvas text-sm font-semibold text-gray-700"
    >
      {letter}
    </span>
  );
}

function itemCount(items: OrderItem[]) {
  const count = items.reduce((sum, item) => sum + item.qty, 0);
  return `${count} ${count === 1 ? "item" : "items"}`;
}

function ItemsList({ order }: { order: CustomerOrder }) {
  return (
    <section aria-labelledby="items-heading" className="px-4 py-5 sm:px-6">
      <h2 id="items-heading" className="text-base font-semibold">
        Items <span className="font-normal text-gray-600">{itemCount(order.items)}</span>
      </h2>
      <ul className="mt-3 divide-y divide-line">
        {order.items.map((item) => (
          <li key={item.productId} className="flex items-center gap-3 py-3 last:pb-0">
            <Initial name={item.nameSnapshot} />
            <div className="min-w-0 flex-1">
              <p className="wrap-break-words text-sm font-medium sm:text-base">{item.nameSnapshot}</p>
              <p className="text-sm text-gray-600">{item.unitSnapshot}</p>
            </div>
            <div className="shrink-0 text-right tabular-nums">
              <p className="text-sm font-semibold sm:text-base">{formatPrice(item.priceSnapshot * item.qty)}</p>
              <p className="text-sm text-gray-600">
                {item.qty} × {formatPrice(item.priceSnapshot)}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Totals({ order }: { order: CustomerOrder }) {
  return (
    <section aria-label="Order total" className="px-4 py-5 sm:px-6">
      <dl className="ml-auto grid max-w-sm gap-1.5 text-sm tabular-nums">
        <div className="flex justify-between gap-4">
          <dt className="text-gray-700">Subtotal</dt>
          <dd>{formatPrice(order.subtotal)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-700">Delivery</dt>
          <dd>{order.deliveryFee === 0 ? "Free" : formatPrice(order.deliveryFee)}</dd>
        </div>
        <div className="mt-1.5 flex items-baseline justify-between gap-4 border-t border-line pt-3">
          <dt className="text-base font-semibold">Total</dt>
          <dd className="text-xl font-semibold">{formatPrice(order.total)}</dd>
        </div>
      </dl>
    </section>
  );
}

function ItemsEditor({
  order,
  busy,
  onSave,
  onDiscard,
  onCancelInstead,
}: {
  order: CustomerOrder;
  busy: boolean;
  onSave: (items: { productId: string; qty: number }[]) => void;
  onDiscard: () => void;
  onCancelInstead: () => void;
}) {
  const [draft, setDraft] = useState<DraftQuantities>(() => draftFromOrder(order.items));
  const change = itemsChange(order.items, draft);
  const preview = deliveryPreview(draftSubtotal(order.items, draft));
  const nothingLeft = change !== null && change.length === 0;
  const setQty = (id: string, qty: number) => setDraft((d) => ({ ...d, [id]: Math.max(0, Math.min(99, qty)) }));

  return (
    <section aria-labelledby="edit-items-heading" className="px-4 py-5 sm:px-6 ">
      <h2 id="edit-items-heading" className="text-base font-semibold">
        Edit items
      </h2>
      <p className="mt-0.5 text-sm text-gray-700">Change quantities or remove items. Prices stay as when you ordered.</p>
      <ul className="mt-3 divide-y divide-line">
        {order.items.map((item) => {
          const qty = draft[item.productId] ?? item.qty;
          const removed = qty === 0;
          return (
            <li key={item.productId} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3">
              <Initial name={item.nameSnapshot} />
              <div className="min-w-0 flex-1 basis-40">
                <p className={`wrap-break-words text-sm font-medium sm:text-base ${removed ? "text-gray-500 line-through" : ""}`}>{item.nameSnapshot}</p>
                <p className="text-sm text-gray-600">
                  {item.unitSnapshot}, {formatPrice(item.priceSnapshot)} each
                </p>
              </div>
              {removed ? (
                <button type="button" onClick={() => setQty(item.productId, item.qty)} className={`${BUTTON_OUTLINE} ml-auto`}>
                  <Undo2 size={15} aria-hidden="true" />
                  Undo remove<span className="sr-only"> {item.nameSnapshot}</span>
                </button>
              ) : (
                <div className="ml-auto flex items-center gap-1">
                  <div className="flex h-10 items-center rounded-lg border border-gray-400">
                    <button
                      type="button"
                      onClick={() => setQty(item.productId, qty - 1)}
                      disabled={qty <= 1}
                      aria-label={`Decrease quantity of ${item.nameSnapshot}`}
                      className="flex h-full w-10 items-center justify-center rounded-l-lg transition-colors hover:bg-gray-50 active:bg-gray-100  disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
                    >
                      <Minus size={15} aria-hidden="true" />
                    </button>
                    <span className="w-8 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                      <span className="sr-only">Quantity of {item.nameSnapshot}: </span>
                      {qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQty(item.productId, qty + 1)}
                      disabled={qty >= 99}
                      aria-label={`Increase quantity of ${item.nameSnapshot}`}
                      className="flex h-full w-10 items-center justify-center rounded-r-lg transition-colors hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-40 motion-reduce:transition-none"
                    >
                      <Plus size={15} aria-hidden="true" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setQty(item.productId, 0)}
                    aria-label={`Remove ${item.nameSnapshot}`}
                    className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-500 text-white transition-colors  motion-reduce:transition-none"
                  >
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <dl className="ml-auto mt-4 grid max-w-sm gap-1.5 border-t border-line pt-4 text-sm tabular-nums">
        <div className="flex justify-between gap-4">
          <dt className="text-gray-700">New subtotal</dt>
          <dd>{formatPrice(preview.total - preview.fee)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-gray-700">Delivery</dt>
          <dd>{preview.fee === 0 ? "Free" : formatPrice(preview.fee)}</dd>
        </div>
        <div className="flex items-baseline justify-between gap-4">
          <dt className="font-semibold">New total</dt>
          <dd className="text-base font-semibold">{formatPrice(preview.total)}</dd>
        </div>
        <p className="text-xs text-gray-600">A preview. The shop confirms the amounts when you save.</p>
      </dl>

      {nothingLeft ? (
        <p role="alert" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
          To remove every item, cancel the order instead.{" "}
          <button type="button" onClick={onCancelInstead} className="rounded font-semibold underline underline-offset-2">
            Cancel order
          </button>
        </p>
      ) : (
        !preview.meetsMinimum && (
          <p role="alert" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-900">
            Orders need a subtotal of at least {formatPrice(MINIMUM_ORDER)}. Add {formatPrice(preview.shortOfMinimum)} more, or cancel the order.
          </p>
        )
      )}

      <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <button type="button" onClick={onDiscard} disabled={busy} className={BUTTON_OUTLINE}>
          Discard changes
        </button>
        <button
          type="button"
          onClick={() => change && onSave(change)}
          disabled={busy || !change || nothingLeft || !preview.meetsMinimum}
          className={BUTTON_PRIMARY}
        >
          {busy ? "Saving…" : "Save changes"}
        </button>
      </div>
    </section>
  );
}

function DeliveryDetails({
  order,
  canChange,
  editing,
  busy,
  onEdit,
  onDiscard,
  onSave,
}: {
  order: CustomerOrder;
  canChange: boolean;
  editing: boolean;
  busy: boolean;
  onEdit: () => void;
  onDiscard: () => void;
  onSave: (delivery: Partial<DeliveryDraft>) => void;
}) {
  const d = order.delivery;
  return (
    <section aria-labelledby="delivery-heading" className="lg:sticky lg:top-24">
      <div className="flex min-h-10 items-center justify-between gap-3">
        <h2 id="delivery-heading" className="text-base font-semibold">
          Delivery
        </h2>
        {canChange && !editing && (
          <button
            type="button"
            onClick={onEdit}
            disabled={busy}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-green-800 transition-colors hover:bg-green-50 active:bg-green-100 disabled:opacity-50 motion-reduce:transition-none"
          >
            <Pencil size={14} aria-hidden="true" />
            Correct details
          </button>
        )}
      </div>
      {editing ? (
        <DeliveryForm current={d} busy={busy} onDiscard={onDiscard} onSave={onSave} />
      ) : (
        <dl className="mt-3 grid gap-4 border-t border-line pt-4 text-sm">
          <div>
            <dt className="text-gray-600">Deliver to</dt>
            <dd className="mt-0.5 font-medium">{d.name}</dd>
            <dd className="wrap-break-words">{d.address}</dd>
            <dd>{d.locality}</dd>
          </div>
          <div>
            <dt className="text-gray-600">Phone</dt>
            <dd className="mt-0.5 tabular-nums">{d.phone}</dd>
          </div>
          {d.note && (
            <div>
              <dt className="text-gray-600">Note for the driver</dt>
              <dd className="mt-0.5 whitespace-pre-line wrap-break-words">{d.note}</dd>
            </div>
          )}
        </dl>
      )}
    </section>
  );
}

function DeliveryForm({
  current,
  busy,
  onDiscard,
  onSave,
}: {
  current: DeliveryDraft;
  busy: boolean;
  onDiscard: () => void;
  onSave: (delivery: Partial<DeliveryDraft>) => void;
}) {
  const [draft, setDraft] = useState<DeliveryDraft>({ phone: current.phone, address: current.address, locality: current.locality });
  const [error, setError] = useState("");
  const change = deliveryChange(current, draft);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft.address.trim() || !draft.locality.trim()) return setError("Please fill in the address and locality.");
    if (!/^\+?\d{7,15}$/.test(draft.phone.replace(/[\s()-]/g, ""))) return setError("Please enter a valid phone number.");
    setError("");
    if (change) onSave(change);
  };

  return (
    <form onSubmit={submit} className="mt-3 grid gap-4 border-t border-line pt-4" noValidate>
      <p className="text-sm text-gray-700">For this order only. Your account isn&apos;t changed.</p>
      <label className="block text-sm font-medium">
        Phone
        <input type="tel" autoComplete="tel" value={draft.phone} onChange={(e) => setDraft({ ...draft, phone: e.target.value })} className={FIELD} />
      </label>
      <label className="block text-sm font-medium">
        Address
        <textarea
          rows={2}
          autoComplete="street-address"
          value={draft.address}
          onChange={(e) => setDraft({ ...draft, address: e.target.value })}
          className={`${FIELD} resize-none`}
          maxLength={300}
        />
      </label>
      <label className="block text-sm font-medium">
        Locality
        <input autoComplete="address-level2" value={draft.locality} onChange={(e) => setDraft({ ...draft, locality: e.target.value })} className={FIELD} maxLength={100} />
      </label>
      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-900">
          {error}
        </p>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onDiscard} disabled={busy} className={BUTTON_OUTLINE}>
          Discard
        </button>
        <button type="submit" disabled={busy || !change} className={BUTTON_PRIMARY}>
          {busy ? "Saving…" : "Save details"}
        </button>
      </div>
    </form>
  );
}

function OrderSkeleton() {
  const bar = "rounded bg-line motion-safe:animate-pulse";
  return (
    <main className="min-h-screen bg-canvas" aria-busy="true">
      <div className="mx-auto max-w-5xl px-4 pt-8 sm:px-6 lg:px-8">
        <div className={`${bar} h-4 w-24`} />
        <div className={`${bar} mt-5 h-8 w-64`} />
        <div className={`${bar} mt-4 h-4 w-80 max-w-full`} />
        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_17rem]">
          <div className="-mx-4 space-y-6 border-y border-line bg-white px-4 py-6 sm:mx-0 sm:rounded-xl sm:border sm:px-6">
            <div className={`${bar} h-6 w-40`} />
            <div className={`${bar} h-10 w-full`} />
            <div className={`${bar} h-24 w-full`} />
          </div>
          <div className="space-y-3">
            <div className={`${bar} h-5 w-24`} />
            <div className={`${bar} h-20 w-full`} />
          </div>
        </div>
      </div>
      <span className="sr-only">Loading your order…</span>
    </main>
  );
}

function LoadProblem({ notFound, text, onRetry }: { notFound: boolean; text: string; onRetry: () => void }) {
  return (
    <main className="min-h-[70vh] bg-canvas px-4 py-16 text-ink">
      <div role="alert" className="mx-auto max-w-md text-center">
        <h1 className="text-2xl font-semibold tracking-tight">{notFound ? "We couldn't find this order" : "This order couldn't load"}</h1>
        <p className="mt-2 text-sm text-gray-700">{notFound ? "It may belong to another account, or the link may be wrong." : text}</p>
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          {!notFound && (
            <button type="button" onClick={onRetry} className={BUTTON_PRIMARY}>
              <RefreshCw size={15} aria-hidden="true" />
              Try again
            </button>
          )}
          <Link href="/orders" className="bg-emerald-700 rounded text-white ">
            Back to my orders
          </Link>
        </div>
      </div>
    </main>
  );
}
