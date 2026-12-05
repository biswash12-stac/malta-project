"use client";

// One order of the logged-in customer: status, progress, items, totals, delivery details, and the
// change/cancel actions while the backend allows them (components/order/OrderTracking.tsx).

import { useEffect } from "react";
import { useParams, useRouter } from "next/navigation";

import OrderTracking from "@/components/order/OrderTracking";
import { useAuth } from "@/context/AuthContext";
import { loginPath } from "@/lib/navigation";

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { user, isLoading, endedByLogout } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!isLoading && !user) router.replace(endedByLogout ? "/login" : loginPath(`/orders/${id}`));
  }, [isLoading, user, router, endedByLogout, id]);

  if (isLoading || !user) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-[#FBF7EF]" aria-busy="true">
        <div className="h-10 w-10 rounded-full border-4 border-gray-200 border-t-green-700 motion-safe:animate-spin" />
        <span className="sr-only">Loading...</span>
      </main>
    );
  }
  return <OrderTracking key={id} orderId={id} />;
}
