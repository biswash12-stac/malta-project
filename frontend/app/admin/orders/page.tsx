"use client";

// Admin orders (backend/API.md → Admin orders and stats). Every change goes through the backend,
// which enforces the status path, the delivery-date rule and "paid once, after delivery".

import { useEffect, useState } from "react";
import {
  Archive,
  Banknote,
  CalendarDays,
  Clock,
  Eye,
  Package,
  RefreshCw,
  RotateCcw,
  Search,
  ShoppingBag,
  X,
} from "lucide-react";

import ArchiveDialog from "@/components/admin/ArchiveDialog";
import { useAuth } from "@/context/AuthContext";
import { apiErrorMessage } from "@/lib/api/client";
import { formatPrice } from "@/lib/money";
import {
  formatDateTime,
  formatDeliveryDate,
  isFinalStatus,
  maltaDayRange,
  nextStatuses,
  orderArchiveBlock,
  PAYMENT_LABELS,
  STATUS_LABELS,
  STATUS_STYLES,
} from "@/lib/order-display";
import {
  archiveOrder,
  getAdminOrder,
  getAdminStats,
  listAdminOrders,
  markOrderPaid,
  restoreOrder,
  setOrderDeliveryDate,
  updateOrderStatus,
} from "@/services/admin.services";
import type { Pagination } from "@/types/api";
import type { AdminOrder, AdminOrderSummary, AdminStats, OrderStatus } from "@/types/order";
import TableScroll from "@/components/admin/TableScroll";

const PAGE_SIZE = 20;
const ALL_STATUSES = Object.keys(STATUS_LABELS) as OrderStatus[];

export default function AdminOrdersPage() {
  const { user, isLoading } = useAuth();
  const isAdmin = !isLoading && user?.role === "admin";

  const [stats, setStats] = useState<AdminStats | null>(null);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "">("");
  // "active": the normal list; "archived": archived (cancelled) orders only.
  const [view, setView] = useState<"active" | "archived">("active");
  const [dateFilter, setDateFilter] = useState("");
  const [page, setPage] = useState(1);
  const [reloadKey, setReloadKey] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [banner, setBanner] = useState("");
  const [busyRowId, setBusyRowId] = useState<string | null>(null);
  const [result, setResult] = useState<{
    key: string;
    orders: AdminOrderSummary[];
    pagination: Pagination | null;
    error: string;
  } | null>(null);

  const requestKey = `${view}|${query}|${statusFilter}|${dateFilter}|${page}|${reloadKey}`;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [search]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    getAdminStats(controller.signal)
      .then(setStats)
      .catch(() => {
        // The cards just stay empty; the order list shows its own error.
      });
    return () => controller.abort();
  }, [isAdmin, reloadKey]);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    const range = dateFilter ? maltaDayRange(dateFilter) : null;
    listAdminOrders(
      {
        page,
        limit: PAGE_SIZE,
        q: query,
        status: statusFilter || undefined,
        from: range?.from,
        to: range?.to,
        archived: view === "archived" || undefined,
      },
      controller.signal
    )
      .then((data) => setResult({ key: requestKey, orders: data.items, pagination: data.pagination, error: "" }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setResult({ key: requestKey, orders: [], pagination: null, error: apiErrorMessage(err) });
      });
    return () => controller.abort();
  }, [isAdmin, view, query, statusFilter, dateFilter, page, requestKey]);

  const loading = result?.key !== requestKey;
  const orders = result?.orders ?? [];
  const pagination = result?.pagination ?? null;
  const listError = loading ? "" : (result?.error ?? "");

  // Keeps the table row in step with an order the backend just returned.
  const replaceRow = (order: AdminOrder) => {
    setResult((current) =>
      current
        ? {
            ...current,
            orders: current.orders.map((row) =>
              row._id === order._id
                ? {
                    ...row,
                    status: order.status,
                    paymentStatus: order.paymentStatus,
                    estimatedDeliveryDate: order.estimatedDeliveryDate,
                  }
                : row
            ),
          }
        : current
    );
  };

  // One status change at a time: the selects are disabled until the backend has answered.
  const changeStatusFromTable = async (row: AdminOrderSummary, status: OrderStatus) => {
    if (status === row.status || busyRowId) return;
    if (status === "cancelled" && !window.confirm(`Cancel ${row.orderNumber}? Its stock goes back on sale.`)) return;
    setBanner("");
    setBusyRowId(row._id);
    try {
      replaceRow(await updateOrderStatus(row._id, status));
      setReloadKey((key) => key + 1); // refresh the stats and the list
    } catch (err) {
      setBanner(apiErrorMessage(err));
    } finally {
      setBusyRowId(null);
    }
  };

  if (!isAdmin) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <p className="text-sm text-gray-600">Loading orders...</p>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Orders Management</h1>
          <p className="mt-1 text-sm text-gray-600">Manage customer orders, payments and deliveries.</p>
        </div>
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <ShoppingBag size={17} />
          {pagination ? `${pagination.total} orders` : "Loading..."}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          title="Orders Today"
          value={stats ? String(stats.ordersToday) : "—"}
          icon={<CalendarDays size={21} />}
          color="bg-purple-50 text-purple-600"
        />
        <StatCard
          title="Pending Orders"
          value={stats ? String(stats.pendingOrders) : "—"}
          icon={<Clock size={21} />}
          color="bg-yellow-50 text-yellow-600"
        />
        <StatCard
          title="Revenue (delivered or paid)"
          value={stats ? formatPrice(stats.totalRevenue) : "—"}
          icon={<Banknote size={21} />}
          color="bg-green-50 text-green-700"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Which orders to list">
        {(["active", "archived"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={view === option}
            onClick={() => {
              setView(option);
              setPage(1);
              setBanner("");
            }}
            className={`rounded-lg px-4 py-2 text-sm font-semibold transition ${
              view === option ? "bg-gray-900 text-white" : "border border-gray-200 bg-white text-gray-700 hover:bg-gray-100"
            }`}
          >
            {option === "active" ? "Orders" : "Archived"}
          </button>
        ))}
        {view === "archived" && (
          <p className="text-sm text-gray-600">
            Cancelled orders moved out of the list. Customers still see them in their own orders.
          </p>
        )}
      </div>

      <div className="rounded-xl border border-gray-200 bg-white p-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="relative">
            <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-600" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Exact order number (NG-...) or phone"
              aria-label="Search by order number or phone"
              maxLength={50}
              className="w-full rounded-lg border border-gray-500 py-2.5 pl-10 pr-3 text-sm outline-none focus:border-green-700"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(event) => {
              setStatusFilter(event.target.value as OrderStatus | "");
              setPage(1);
            }}
            aria-label="Filter by status"
            className="rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-green-700"
          >
            <option value="">All Statuses</option>
            {ALL_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABELS[status]}
              </option>
            ))}
          </select>
          <input
            type="date"
            value={dateFilter}
            onChange={(event) => {
              setDateFilter(event.target.value);
              setPage(1);
            }}
            aria-label="Orders placed on (Malta time)"
            className="rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-green-700"
          />
        </div>
        <div className="mt-3 flex justify-between text-xs text-gray-600">
          <span>{loading ? "Loading..." : `${pagination?.total ?? 0} orders found`}</span>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setQuery("");
              setStatusFilter("");
              setDateFilter("");
              setPage(1);
            }}
            className="font-medium text-green-700 hover:underline"
          >
            Clear filters
          </button>
        </div>
      </div>

      {banner && (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {banner}
        </p>
      )}

      <div className="overflow-hidden rounded-xl border border-gray-200 bg-white">
        <TableScroll label="Orders table">
          <table className={`w-full min-w-[950px] text-left ${loading ? "opacity-60" : ""}`}>
            <thead className="bg-gray-50 text-xs uppercase text-gray-600">
              <tr>
                <th className="px-5 py-4">Order</th>
                <th className="px-5 py-4">Customer</th>
                <th className="px-5 py-4">Date</th>
                <th className="px-5 py-4">Total</th>
                <th className="px-5 py-4">Payment</th>
                <th className="px-5 py-4">Status</th>
                <th className="px-5 py-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.map((order) => (
                <tr key={order._id} className="hover:bg-gray-50">
                  <td className="px-5 py-4">
                    <p className="font-semibold text-gray-900">{order.orderNumber}</p>
                    {order.estimatedDeliveryDate && (
                      <p className="mt-1 text-xs text-gray-600">
                        Delivery {formatDeliveryDate(order.estimatedDeliveryDate)}
                      </p>
                    )}
                  </td>
                  <td className="px-5 py-4">
                    <p className="font-medium text-gray-800">{order.delivery.name}</p>
                    <p className="mt-1 text-xs text-gray-600">
                      {order.delivery.phone} · {order.delivery.locality}
                    </p>
                  </td>
                  <td className="px-5 py-4 text-sm text-gray-600">{formatDateTime(order.createdAt)}</td>
                  <td className="px-5 py-4 font-semibold text-gray-900">{formatPrice(order.total)}</td>
                  <td className="px-5 py-4">
                    <span
                      className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                        order.paymentStatus === "paid" ? "bg-green-100 text-green-700" : "bg-orange-100 text-orange-700"
                      }`}
                    >
                      {PAYMENT_LABELS[order.paymentStatus]}
                    </span>
                  </td>
                  <td className="px-5 py-4">
                    {isFinalStatus(order.status) ? (
                      <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${STATUS_STYLES[order.status]}`}>
                        {STATUS_LABELS[order.status]}
                      </span>
                    ) : (
                      <select
                        value={order.status}
                        onChange={(event) => void changeStatusFromTable(order, event.target.value as OrderStatus)}
                        disabled={busyRowId !== null}
                        aria-busy={busyRowId === order._id}
                        aria-label={`Status of ${order.orderNumber}`}
                        className={`rounded-full border-0 px-3 py-1.5 text-xs font-semibold outline-none ${STATUS_STYLES[order.status]}`}
                      >
                        {[order.status, ...nextStatuses(order.status)].map((status) => (
                          <option key={status} value={status}>
                            {status === order.status ? STATUS_LABELS[status] : `→ ${STATUS_LABELS[status]}`}
                          </option>
                        ))}
                      </select>
                    )}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedId(order._id)}
                      className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-3 py-2 text-sm font-medium text-gray-700 hover:border-green-700 hover:text-green-700"
                    >
                      <Eye size={16} />
                      View
                    </button>
                  </td>
                </tr>
              ))}

              {!loading && orders.length === 0 && (
                <tr>
                  <td colSpan={7} className="px-5 py-14 text-center">
                    <Package size={35} className="mx-auto mb-3 text-gray-300" />
                    {listError ? (
                      <>
                        <p className="font-medium text-gray-700">Orders couldn&apos;t load</p>
                        <p className="mt-1 text-sm text-gray-600">{listError}</p>
                        <button
                          type="button"
                          onClick={() => setReloadKey((key) => key + 1)}
                          className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-green-700 hover:underline"
                        >
                          <RefreshCw size={14} /> Try again
                        </button>
                      </>
                    ) : (
                      <>
                        <p className="font-medium text-gray-700">No orders found</p>
                        <p className="mt-1 text-sm text-gray-600">
                          Try changing your filters. Search needs an exact order number or phone.
                        </p>
                      </>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </TableScroll>
      </div>

      {pagination && pagination.totalPages > 1 && (
        <nav aria-label="Order pages" className="flex items-center justify-center gap-3">
          <button
            type="button"
            disabled={page <= 1 || loading}
            onClick={() => setPage(page - 1)}
            className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm disabled:opacity-40"
          >
            Previous
          </button>
          <span className="text-sm text-gray-600">
            Page {page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= pagination.totalPages || loading}
            onClick={() => setPage(page + 1)}
            className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm disabled:opacity-40"
          >
            Next
          </button>
        </nav>
      )}

      {selectedId && (
        <OrderDetailsDialog
          orderId={selectedId}
          onClose={() => setSelectedId(null)}
          onChanged={(order) => {
            replaceRow(order);
            setReloadKey((key) => key + 1);
          }}
          onArchiveChanged={() => {
            // Archived or restored: the order leaves the list being shown.
            setSelectedId(null);
            setReloadKey((key) => key + 1);
          }}
        />
      )}
    </div>
  );
}

function OrderDetailsDialog({
  orderId,
  onClose,
  onChanged,
  onArchiveChanged,
}: {
  orderId: string;
  onClose: () => void;
  onChanged: (order: AdminOrder) => void;
  onArchiveChanged: () => void;
}) {
  const [order, setOrder] = useState<AdminOrder | null>(null);
  const [loadError, setLoadError] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [nextStatus, setNextStatus] = useState<OrderStatus | "">("");
  const [statusNote, setStatusNote] = useState("");
  const [deliveryDate, setDeliveryDate] = useState<string | null>(null); // null: not edited
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [archiveError, setArchiveError] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    getAdminOrder(orderId, controller.signal)
      .then(setOrder)
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setLoadError(apiErrorMessage(err, "We couldn't load this order."));
      });
    return () => controller.abort();
  }, [orderId]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // Runs one backend change; the response replaces the order shown.
  const run = async (change: () => Promise<AdminOrder>) => {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const updated = await change();
      setOrder(updated);
      onChanged(updated);
      setNextStatus("");
      setStatusNote("");
      setDeliveryDate(null);
    } catch (err) {
      setError(apiErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  // A refusal stays in the confirmation dialog, so the reason is read where the decision was made.
  const archive = async () => {
    if (!order || busy) return;
    setBusy(true);
    setArchiveError("");
    try {
      await archiveOrder(order._id);
      onArchiveChanged();
    } catch (err) {
      setArchiveError(apiErrorMessage(err));
      setBusy(false);
    }
  };

  const restore = async () => {
    if (!order || busy) return;
    setBusy(true);
    setError("");
    try {
      await restoreOrder(order._id);
      onArchiveChanged();
    } catch (err) {
      setError(apiErrorMessage(err));
      setBusy(false);
    }
  };

  const savedDate = order?.estimatedDeliveryDate ? order.estimatedDeliveryDate.slice(0, 10) : "";
  const archiveBlock = order ? orderArchiveBlock(order) : null;
  const dateValue = deliveryDate ?? savedDate;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-5" role="dialog" aria-modal="true" aria-label="Order details">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-gray-100 bg-white px-5 py-4">
          <div>
            <h2 className="text-lg font-bold text-gray-900">Order Details</h2>
            <p className="text-sm text-gray-600">{order?.orderNumber ?? "Loading..."}</p>
          </div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" aria-label="Close order details">
            <X size={20} />
          </button>
        </div>

        {loadError ? (
          <p role="alert" className="p-5 text-sm text-red-700">
            {loadError}
          </p>
        ) : !order ? (
          <div className="h-64 animate-pulse bg-gray-50" aria-busy="true" />
        ) : (
          <div className="space-y-6 p-5">
            {error && (
              <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {error}
              </p>
            )}

            <section>
              <h3 className="mb-3 font-semibold text-gray-900">Customer</h3>
              <div className="grid gap-3 rounded-xl bg-gray-50 p-4 text-sm sm:grid-cols-2">
                <Info label="Delivery name" value={order.delivery.name} />
                <Info label="Account" value={order.user ? `${order.user.username} (${order.user.email})` : "Deleted account"} />
                <Info label="Phone" value={order.delivery.phone} />
                <Info label="Address" value={`${order.delivery.address}, ${order.delivery.locality}`} />
                {order.delivery.note && (
                  <div className="sm:col-span-2">
                    <p className="text-xs text-gray-600">Note from the customer</p>
                    <p className="mt-1 whitespace-pre-line font-medium text-gray-800">{order.delivery.note}</p>
                  </div>
                )}
              </div>
            </section>

            <section>
              <h3 className="mb-3 font-semibold text-gray-900">Ordered Products</h3>
              <div className="space-y-3">
                {order.items.map((item) => (
                  <div key={item.productId} className="flex items-center gap-3 rounded-xl border border-gray-100 p-3">
                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-gray-900">{item.nameSnapshot}</p>
                      <p className="text-xs text-gray-600">
                        {formatPrice(item.priceSnapshot)} × {item.qty} · {item.unitSnapshot}
                        {item.skuSnapshot && <span className="ml-1 font-mono"> · {item.skuSnapshot}</span>}
                      </p>
                    </div>
                    <p className="font-semibold text-gray-900">{formatPrice(item.priceSnapshot * item.qty)}</p>
                  </div>
                ))}
              </div>
              <div className="ml-auto mt-4 max-w-xs space-y-2 text-sm">
                <div className="flex justify-between text-gray-600">
                  <span>Subtotal</span>
                  <span>{formatPrice(order.subtotal)}</span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Delivery</span>
                  <span>{order.deliveryFee === 0 ? "Free" : formatPrice(order.deliveryFee)}</span>
                </div>
                <div className="flex justify-between border-t border-gray-200 pt-3 text-base font-bold text-gray-900">
                  <span>Total (cash on delivery)</span>
                  <span>{formatPrice(order.total)}</span>
                </div>
              </div>
            </section>

            <section className="grid gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-sm font-semibold text-gray-700">
                  Status:{" "}
                  <span className={`rounded-full px-2.5 py-1 text-xs ${STATUS_STYLES[order.status]}`}>
                    {STATUS_LABELS[order.status]}
                  </span>
                </p>
                {isFinalStatus(order.status) ? (
                  <p className="text-xs text-gray-600">This order is {STATUS_LABELS[order.status].toLowerCase()}; its status can&apos;t change.</p>
                ) : (
                  <form
                    className="space-y-2"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (!nextStatus) return;
                      if (nextStatus === "cancelled" && !window.confirm("Cancel this order? Its stock goes back on sale.")) return;
                      void run(() => updateOrderStatus(order._id, nextStatus, statusNote));
                    }}
                  >
                    <select
                      value={nextStatus}
                      onChange={(event) => setNextStatus(event.target.value as OrderStatus | "")}
                      aria-label="Change status to"
                      className="w-full rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-green-700"
                    >
                      <option value="">Change status to...</option>
                      {nextStatuses(order.status).map((status) => (
                        <option key={status} value={status}>
                          {STATUS_LABELS[status]}
                        </option>
                      ))}
                    </select>
                    <input
                      value={statusNote}
                      onChange={(event) => setStatusNote(event.target.value)}
                      placeholder="Note for the history (optional)"
                      aria-label="Note for the status change"
                      maxLength={500}
                      className="w-full rounded-lg border border-gray-500 px-3 py-2 text-sm outline-none focus:border-green-700"
                    />
                    <button
                      type="submit"
                      disabled={!nextStatus || busy}
                      className="w-full rounded-lg bg-green-700 px-3 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      Update status
                    </button>
                  </form>
                )}
              </div>

              <div>
                <p className="mb-2 text-sm font-semibold text-gray-700">
                  Payment: <span className="font-normal">{PAYMENT_LABELS[order.paymentStatus]}</span>
                </p>
                {order.paymentStatus === "pending" && order.status === "delivered" ? (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Record ${formatPrice(order.total)} cash as collected? This can't be undone.`)) {
                        void run(() => markOrderPaid(order._id));
                      }
                    }}
                    className="w-full rounded-lg bg-orange-100 px-3 py-2.5 text-sm font-semibold text-orange-700 transition hover:bg-orange-200 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Mark as Paid (cash collected)
                  </button>
                ) : (
                  <p className="text-xs text-gray-600">
                    {order.paymentStatus === "paid"
                      ? "Cash collected. Payment is final."
                      : "An order can be marked as paid once it's delivered."}
                  </p>
                )}
              </div>
            </section>

            <section>
              <label htmlFor="delivery-date" className="mb-2 block text-sm font-semibold text-gray-700">
                Estimated Delivery Date
              </label>
              {isFinalStatus(order.status) ? (
                <p className="text-sm text-gray-600">
                  {order.estimatedDeliveryDate ? formatDeliveryDate(order.estimatedDeliveryDate) : "None"} (can&apos;t change
                  once the order is {STATUS_LABELS[order.status].toLowerCase()})
                </p>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    id="delivery-date"
                    type="date"
                    value={dateValue}
                    onChange={(event) => setDeliveryDate(event.target.value)}
                    className="rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-green-700"
                  />
                  <button
                    type="button"
                    disabled={busy || !dateValue || dateValue === savedDate}
                    onClick={() => void run(() => setOrderDeliveryDate(order._id, dateValue))}
                    className="rounded-lg bg-green-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    Save date
                  </button>
                  {savedDate && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void run(() => setOrderDeliveryDate(order._id, null))}
                      className="rounded-lg border border-gray-200 px-4 py-2.5 text-sm text-gray-600 hover:border-red-300 hover:text-red-600 disabled:opacity-50"
                    >
                      Clear
                    </button>
                  )}
                </div>
              )}
            </section>

            <section className="rounded-xl border border-gray-200 p-4">
              <h3 className="font-semibold text-gray-900">Archive</h3>
              {order.deletedAt ? (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-gray-600">
                    Archived {formatDateTime(order.deletedAt)}. It&apos;s out of the order list; the customer still sees it.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void restore()}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-200 px-4 py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:opacity-50"
                  >
                    <RotateCcw size={16} aria-hidden="true" />
                    Restore order
                  </button>
                </div>
              ) : archiveBlock ? (
                <p className="mt-2 text-sm text-gray-600">{archiveBlock}</p>
              ) : (
                <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-gray-600">
                    Move this cancelled order out of the order list. The customer still sees it in their orders.
                  </p>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      setArchiveError("");
                      setConfirmArchive(true);
                    }}
                    className="inline-flex items-center gap-2 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-semibold text-gray-800 hover:bg-amber-50 hover:text-amber-900 disabled:opacity-50"
                  >
                    <Archive size={16} aria-hidden="true" />
                    Archive order
                  </button>
                </div>
              )}
            </section>

            <section>
              <h3 className="mb-3 font-semibold text-gray-900">History</h3>
              <ol className="space-y-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
                {order.statusHistory.map((entry, index) => (
                  <li key={`${entry.at}-${index}`}>
                    <span className="font-semibold text-gray-800">{STATUS_LABELS[entry.status]}</span> ·{" "}
                    {formatDateTime(entry.at)}
                    {entry.note && <span className="text-gray-600"> · {entry.note}</span>}
                  </li>
                ))}
              </ol>
              <p className="mt-2 text-xs text-gray-600">Placed {formatDateTime(order.createdAt)} · Cash on delivery</p>
            </section>
          </div>
        )}
      </div>

      {confirmArchive && order && (
        <ArchiveDialog
          title={`Archive ${order.orderNumber}?`}
          confirmLabel="Archive order"
          busy={busy}
          error={archiveError}
          onCancel={() => setConfirmArchive(false)}
          onConfirm={() => void archive()}
        >
          <p>
            It leaves the order list and today&apos;s count. Nothing is deleted: the order, its items and its history are
            kept, the customer still sees it, and you can restore it from Archived.
          </p>
        </ArchiveDialog>
      )}
    </div>
  );
}

function StatCard({ title, value, icon, color }: { title: string; value: string; icon: React.ReactNode; color: string }) {
  return (
    <div className="rounded-xl border border-gray-200 bg-white p-5">
      <div className="flex items-center justify-between">
        <p className="text-sm text-gray-600">{title}</p>
        <div className={`rounded-lg p-2.5 ${color}`}>{icon}</div>
      </div>
      <p className="mt-4 text-2xl font-bold text-gray-900">{value}</p>
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-gray-600">{label}</p>
      <p className="mt-1 break-words font-medium text-gray-800">{value}</p>
    </div>
  );
}
