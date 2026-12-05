"use client";

// The product's admin stock changes, newest first (GET /admin/products/:id/stock-history). Orders change
// stock too; those changes are on the orders, not here.
import { useEffect, useState } from "react";

import { apiErrorMessage } from "@/lib/api/client";
import { formatDateTime } from "@/lib/order-display";
import { getStockHistory } from "@/services/admin.services";
import type { StockAdjustment } from "@/types/product";

const PAGE_SIZE = 20;

type State =
  | { status: "loading" }
  | { status: "error"; message: string }
  | { status: "ready"; items: StockAdjustment[]; total: number };

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

export default function StockHistory({ productId }: { productId: string }) {
  const [state, setState] = useState<State>({ status: "loading" });

  useEffect(() => {
    const controller = new AbortController();
    getStockHistory(productId, 1, PAGE_SIZE, controller.signal)
      .then((page) => setState({ status: "ready", items: page.items, total: page.pagination.total }))
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === "AbortError") return;
        setState({ status: "error", message: apiErrorMessage(err, "The stock history couldn't load.") });
      });
    return () => controller.abort();
  }, [productId]);

  return (
    <section aria-labelledby="stock-history-heading" className="rounded-xl border border-gray-200 bg-white p-6">
      <h2 id="stock-history-heading" className="text-lg font-semibold text-gray-900">
        Stock history
      </h2>
      {state.status === "loading" && <p className="mt-3 text-sm text-gray-600">Loading…</p>}
      {state.status === "error" && (
        <p role="alert" className="mt-3 text-sm text-red-700">
          {state.message}
        </p>
      )}
      {state.status === "ready" && state.items.length === 0 && (
        <p className="mt-3 text-sm text-gray-600">No stock changes yet.</p>
      )}
      {state.status === "ready" && state.items.length > 0 && (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] text-left text-sm">
              <thead className="border-b border-gray-200 text-gray-600">
                <tr>
                  <th scope="col" className="py-2 pr-4 font-medium">When</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Change</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Stock</th>
                  <th scope="col" className="py-2 pr-4 font-medium">Reason</th>
                  <th scope="col" className="py-2 font-medium">By</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 text-gray-800">
                {state.items.map((entry) => (
                  <tr key={entry._id}>
                    <td className="py-2 pr-4 whitespace-nowrap">{formatDateTime(entry.createdAt)}</td>
                    <td className="py-2 pr-4 font-medium">{signed(entry.change)}</td>
                    <td className="py-2 pr-4 whitespace-nowrap">
                      {entry.before} → {entry.after}
                    </td>
                    <td className="py-2 pr-4">{entry.reason ?? "—"}</td>
                    <td className="py-2">{entry.by?.username ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {state.total > state.items.length && (
            <p className="mt-3 text-xs text-gray-600">
              The latest {state.items.length} of {state.total} changes.
            </p>
          )}
        </>
      )}
    </section>
  );
}
