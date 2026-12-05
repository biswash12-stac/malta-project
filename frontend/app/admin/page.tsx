"use client";

// Admin dashboard: GET /admin/stats (revenue from delivered or paid orders; "today" in Malta time),
// plus counts from GET /admin/orders and GET /admin/products (their pagination totals).

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, Clock, Euro, Eye, Package, Plus, ShoppingBag, Users } from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { formatPrice } from "@/lib/money";
import { formatDateTime, STATUS_LABELS, STATUS_STYLES } from "@/lib/order-display";
import { getAdminStats, listAdminOrders, listAdminProducts } from "@/services/admin.services";
import type { AdminOrderSummary, AdminStats, OrderStatus } from "@/types/order";
import TableScroll from "@/components/admin/TableScroll";
import { SITE_NAME } from "@/lib/site";

const STATUSES = Object.keys(STATUS_LABELS) as OrderStatus[];

function StatCard({
  title,
  value,
  description,
  icon: Icon,
  iconStyle,
}: {
  title: string;
  value: string;
  description: string;
  icon: React.ElementType;
  iconStyle: string;
}) {
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:shadow-md">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm font-medium text-gray-600">{title}</p>
          <h3 className="mt-3 text-2xl font-bold text-gray-900 sm:text-3xl">{value}</h3>
        </div>
        <div className={`rounded-xl p-3 ${iconStyle}`}>
          <Icon size={23} />
        </div>
      </div>
      <p className="mt-4 text-xs text-gray-600">{description}</p>
    </div>
  );
}

type Dashboard = {
  stats: AdminStats;
  totalProducts: number;
  recentOrders: AdminOrderSummary[];
  statusCounts: Record<OrderStatus, number>;
};

export default function AdminDashboard() {
  const { user, isLoading } = useAuth();
  const isAdmin = !isLoading && user?.role === "admin";
  const [data, setData] = useState<Dashboard | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    const { signal } = controller;
    Promise.all([
      getAdminStats(signal),
      listAdminProducts({ limit: 1 }, signal),
      listAdminOrders({ limit: 5 }, signal),
      Promise.all(STATUSES.map((status) => listAdminOrders({ status, limit: 1 }, signal))),
    ])
      .then(([stats, products, recent, byStatus]) =>
        setData({
          stats,
          totalProducts: products.pagination.total,
          recentOrders: recent.items,
          statusCounts: Object.fromEntries(
            STATUSES.map((status, index) => [status, byStatus[index].pagination.total])
          ) as Record<OrderStatus, number>,
        })
      )
      .catch((err: unknown) => {
        if (!(err instanceof Error && err.name === "AbortError")) setFailed(true);
      });
    return () => controller.abort();
  }, [isAdmin]);

  const totalOrders = data ? Object.values(data.statusCounts).reduce((sum, count) => sum + count, 0) : 0;
  const show = (value: string) => (data ? value : failed ? "—" : "...");

  return (
    <div>
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <p className="text-sm font-semibold text-green-700">OVERVIEW</p>
            <h1 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">Dashboard</h1>
            <p className="mt-2 text-sm text-gray-600">Welcome to your Malta store management dashboard.</p>
          </div>
          <Link
            href="/admin/products/add"
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-green-700 px-5 py-3 text-sm font-semibold text-white transition hover:bg-green-800"
          >
            <Plus size={18} />
            Add New Product
          </Link>
        </div>

        {failed && (
          <p role="alert" className="mb-7 rounded-xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
            The dashboard figures couldn&apos;t load. Refresh the page to try again.
          </p>
        )}

        <section>
          <div className="mb-5">
            <h2 className="text-lg font-bold text-gray-900">Store Statistics</h2>
            <p className="mt-1 text-sm text-gray-600">An overview of your store activity.</p>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              title="Total Revenue"
              value={show(formatPrice(data?.stats.totalRevenue ?? 0))}
              description="From orders delivered or paid"
              icon={Euro}
              iconStyle="bg-green-50 text-green-700"
            />
            <StatCard
              title="Today's Orders"
              value={show(String(data?.stats.ordersToday ?? 0))}
              description="Placed today (Malta time)"
              icon={ShoppingBag}
              iconStyle="bg-blue-50 text-blue-700"
            />
            <StatCard
              title="Pending Orders"
              value={show(String(data?.stats.pendingOrders ?? 0))}
              description="Awaiting confirmation"
              icon={Clock}
              iconStyle="bg-amber-50 text-amber-700"
            />
            <StatCard
              title="Total Products"
              value={show(String(data?.totalProducts ?? 0))}
              description="Including hidden products"
              icon={Package}
              iconStyle="bg-purple-50 text-purple-700"
            />
          </div>
        </section>

        <div className="mt-9 grid grid-cols-1 gap-6 xl:grid-cols-[1.6fr_1fr]">
          <section className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
            <div className="flex items-center justify-between border-b border-gray-100 p-5">
              <div>
                <h2 className="font-bold text-gray-900">Recent Orders</h2>
                <p className="mt-1 text-xs text-gray-600">Latest customer orders</p>
              </div>
              <Link
                href="/admin/orders"
                className="flex items-center gap-1 text-sm font-semibold text-green-700 hover:text-green-900"
              >
                View All
                <ArrowUpRight size={16} />
              </Link>
            </div>

            <TableScroll label="Recent orders table">
              <table className="w-full min-w-[620px] text-left">
                <thead className="bg-gray-50 text-xs uppercase text-gray-600">
                  <tr>
                    <th className="px-5 py-4">Order</th>
                    <th className="px-5 py-4">Customer</th>
                    <th className="px-5 py-4">Total</th>
                    <th className="px-5 py-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {(data?.recentOrders ?? []).map((order) => (
                    <tr key={order._id} className="hover:bg-gray-50">
                      <td className="px-5 py-4">
                        <p className="text-sm font-semibold text-gray-900">{order.orderNumber}</p>
                        <p className="mt-1 text-xs text-gray-600">{formatDateTime(order.createdAt)}</p>
                      </td>
                      <td className="px-5 py-4">
                        <p className="text-sm font-medium text-gray-800">{order.delivery.name}</p>
                        <p className="mt-1 text-xs text-gray-600">{order.delivery.phone}</p>
                      </td>
                      <td className="px-5 py-4 text-sm font-semibold text-gray-900">{formatPrice(order.total)}</td>
                      <td className="px-5 py-4">
                        <span className={`rounded-full px-3 py-1.5 text-xs font-semibold ${STATUS_STYLES[order.status]}`}>
                          {STATUS_LABELS[order.status]}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {data && data.recentOrders.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-10 text-center text-sm text-gray-600">
                        No orders yet.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </TableScroll>

            <div className="border-t border-gray-100 p-4">
              <Link
                href="/admin/orders"
                className="flex items-center justify-center gap-2 text-sm font-semibold text-gray-600 hover:text-green-700"
              >
                Manage all orders
                <ArrowRight size={16} />
              </Link>
            </div>
          </section>

          <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="mb-6">
              <h2 className="font-bold text-gray-900">Order Status</h2>
              <p className="mt-1 text-xs text-gray-600">All orders by current status</p>
            </div>
            <div className="space-y-5">
              {STATUSES.map((status) => {
                const count = data?.statusCounts[status] ?? 0;
                const percentage = totalOrders > 0 ? (count / totalOrders) * 100 : 0;
                return (
                  <div key={status}>
                    <div className="mb-2 flex items-center justify-between">
                      <span className="text-sm font-medium text-gray-600">{STATUS_LABELS[status]}</span>
                      <span className="text-sm font-bold text-gray-900">{data ? count : "..."}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-gray-100">
                      <div className="h-full rounded-full bg-green-600 transition-all" style={{ width: `${percentage}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
            <Link
              href="/admin/orders"
              className="mt-7 flex items-center justify-center gap-2 rounded-xl border border-gray-200 py-3 text-sm font-semibold text-gray-700 transition hover:border-green-700 hover:text-green-700"
            >
              View Orders
              <ArrowRight size={16} />
            </Link>
          </section>
        </div>

        <section className="mt-9">
          <h2 className="mb-5 text-lg font-bold text-gray-900">Quick Actions</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <QuickAction href="/admin/products/add" icon={Plus} style="bg-green-50 text-green-700" hover="hover:border-green-300" title="Add Product" text="Create a new product" />
            <QuickAction href="/admin/orders" icon={Eye} style="bg-blue-50 text-blue-700" hover="hover:border-blue-300" title="View Orders" text="Review customer orders" />
            <QuickAction href="/admin/categories" icon={Package} style="bg-purple-50 text-purple-700" hover="hover:border-purple-300" title="Categories" text="Organize your products" />
            <QuickAction href="/admin/settings" icon={Users} style="bg-orange-50 text-orange-700" hover="hover:border-orange-300" title="Account Settings" text="Manage admin account" />
          </div>
        </section>

        <footer className="mt-10 border-t border-gray-200 py-6 text-center text-xs text-gray-600">{SITE_NAME} admin panel</footer>
      </div>
    </div>
  );
}

function QuickAction({
  href,
  icon: Icon,
  style,
  hover,
  title,
  text,
}: {
  href: string;
  icon: React.ElementType;
  style: string;
  hover: string;
  title: string;
  text: string;
}) {
  return (
    <Link
      href={href}
      className={`flex items-center gap-4 rounded-2xl border border-gray-200 bg-white p-5 transition hover:shadow-sm ${hover}`}
    >
      <div className={`rounded-xl p-3 ${style}`}>
        <Icon size={22} />
      </div>
      <div>
        <p className="text-sm font-bold text-gray-900">{title}</p>
        <p className="mt-1 text-xs text-gray-600">{text}</p>
      </div>
    </Link>
  );
}
