"use client";

// Customers (read-only): GET /admin/users and GET /admin/users/:id. Accounts can't be edited or disabled
// here; that needs an owner decision. The admin layout hides this page from non-admins, and the backend
// refuses every request from them.
import { useEffect, useState, type FormEvent } from "react";

import { apiErrorMessage } from "@/lib/api/client";
import { formatPrice } from "@/lib/money";
import { formatDateTime, STATUS_LABELS } from "@/lib/order-display";
import { getAdminUser, listAdminUsers } from "@/services/admin.services";
import type { Paginated } from "@/types/api";
import type { AdminUser, AdminUserDetail } from "@/types/user";

const PAGE_SIZE = 20;
type Role = "" | AdminUser["role"];

export default function AdminCustomersPage() {
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [role, setRole] = useState<Role>("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<{ key: string; data: Paginated<AdminUser> | null; error: string } | null>(
    null
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<{ id: string; data: AdminUserDetail | null; error: string } | null>(null);

  const key = `${page}|${query}|${role}`;
  useEffect(() => {
    const controller = new AbortController();
    listAdminUsers({ page, limit: PAGE_SIZE, q: query, role: role || undefined }, controller.signal)
      .then((data) => setResult({ key, data, error: "" }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setResult({ key, data: null, error: apiErrorMessage(err, "Customers couldn't load.") });
      });
    return () => controller.abort();
  }, [key, page, query, role]);

  useEffect(() => {
    if (!selectedId) return;
    const controller = new AbortController();
    getAdminUser(selectedId, controller.signal)
      .then((data) => setDetail({ id: selectedId, data, error: "" }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setDetail({ id: selectedId, data: null, error: apiErrorMessage(err, "This customer couldn't load.") });
      });
    return () => controller.abort();
  }, [selectedId]);

  const loading = result?.key !== key;
  const users = result?.data?.items ?? [];
  const pagination = result?.data?.pagination;
  const current = detail && detail.id === selectedId ? detail : null;

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setQuery(search.trim());
    setPage(1);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-2xl font-bold text-gray-900">Customers</h1>

      <form onSubmit={onSearch} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex-1">
          <label htmlFor="customer-search" className="mb-1 block text-sm font-medium text-gray-700">
            Name or email
          </label>
          <input
            id="customer-search"
            type="search"
            value={search}
            maxLength={100}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-800 outline-none focus:border-black"
          />
        </div>
        <div>
          <label htmlFor="customer-role" className="mb-1 block text-sm font-medium text-gray-700">
            Role
          </label>
          <select
            id="customer-role"
            value={role}
            onChange={(e) => {
              setRole(e.target.value as Role);
              setPage(1);
            }}
            className="w-full rounded-lg border border-gray-200 bg-white px-4 py-2.5 text-sm text-gray-800 sm:w-40"
          >
            <option value="">All</option>
            <option value="customer">Customers</option>
            <option value="admin">Admins</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-gray-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-gray-800"
        >
          Search
        </button>
      </form>

      {result?.error && !loading ? (
        <p role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          {result.error}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white" aria-busy={loading}>
          <table className="w-full min-w-[640px] text-left text-sm">
            <thead className="border-b border-gray-200 text-gray-600">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Name</th>
                <th scope="col" className="px-4 py-3 font-medium">Email</th>
                <th scope="col" className="px-4 py-3 font-medium">Role</th>
                <th scope="col" className="px-4 py-3 font-medium">Joined</th>
                <th scope="col" className="px-4 py-3 font-medium">
                  <span className="sr-only">Orders</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-800">
              {users.map((user) => (
                <tr key={user._id} className={user._id === selectedId ? "bg-gray-50" : undefined}>
                  <td className="px-4 py-3 font-medium">{user.username}</td>
                  <td className="px-4 py-3 break-all">{user.email}</td>
                  <td className="px-4 py-3 capitalize">{user.role}</td>
                  <td className="px-4 py-3 whitespace-nowrap">{formatDateTime(user.createdAt)}</td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedId(user._id === selectedId ? null : user._id)}
                      aria-expanded={user._id === selectedId}
                      aria-controls="customer-detail"
                      className="rounded-lg border border-gray-200 px-3 py-1.5 text-xs font-semibold hover:border-gray-900"
                    >
                      {user._id === selectedId ? "Hide orders" : "Show orders"}
                      <span className="sr-only"> of {user.username}</span>
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && users.length === 0 && (
            <p className="px-4 py-6 text-center text-sm text-gray-600">No customers match.</p>
          )}
          {loading && users.length === 0 && <p className="px-4 py-6 text-center text-sm text-gray-600">Loading…</p>}
        </div>
      )}

      {pagination && pagination.totalPages > 1 && (
        <nav aria-label="Customer pages" className="flex items-center justify-center gap-3 text-sm">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-lg border border-gray-200 px-3 py-1.5 disabled:opacity-50"
          >
            Previous
          </button>
          <span>
            Page {pagination.page} of {pagination.totalPages}
          </span>
          <button
            type="button"
            disabled={page >= pagination.totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-lg border border-gray-200 px-3 py-1.5 disabled:opacity-50"
          >
            Next
          </button>
        </nav>
      )}

      {selectedId && (
        <section id="customer-detail" aria-live="polite" className="rounded-xl border border-gray-200 bg-white p-6">
          {!current ? (
            <p className="text-sm text-gray-600">Loading…</p>
          ) : current.error ? (
            <p role="alert" className="text-sm text-red-700">
              {current.error}
            </p>
          ) : current.data ? (
            <>
              <h2 className="text-lg font-semibold text-gray-900">{current.data.user.username}</h2>
              <p className="mt-1 break-all text-sm text-gray-600">{current.data.user.email}</p>
              <p className="mt-1 text-sm text-gray-600">
                {current.data.orders.count} {current.data.orders.count === 1 ? "order" : "orders"}
              </p>
              {current.data.orders.recent.length > 0 && (
                <table className="mt-4 w-full text-left text-sm">
                  <caption className="mb-2 text-left text-sm font-medium text-gray-700">Latest orders</caption>
                  <thead className="text-gray-600">
                    <tr>
                      <th scope="col" className="py-2 pr-4 font-medium">Order</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Placed</th>
                      <th scope="col" className="py-2 pr-4 font-medium">Status</th>
                      <th scope="col" className="py-2 font-medium">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {current.data.orders.recent.map((order) => (
                      <tr key={order._id}>
                        <td className="py-2 pr-4 font-medium">{order.orderNumber}</td>
                        <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(order.createdAt)}</td>
                        <td className="py-2 pr-4">{STATUS_LABELS[order.status]}</td>
                        <td className="py-2">{formatPrice(order.total)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </>
          ) : null}
        </section>
      )}
    </div>
  );
}
