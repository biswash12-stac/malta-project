import type { Metadata } from "next";
import Link from "next/link";

import LegalPage from "@/components/legal/LegalPage";
import { DELIVERY_FEE, FREE_DELIVERY_FROM, MINIMUM_ORDER } from "@/lib/delivery";
import { formatPrice } from "@/lib/money";

// Delivery & ordering questions, answered in plain sentences so people and answer engines can quote them.
// Every answer is a rule the shop already enforces: the amounts come from lib/delivery.ts (copied from the
// backend), the 60-minute window from the order rules, returns from /returns. Nothing about delivery times
// or opening hours: those aren't decided. No FAQPage markup (Google no longer shows FAQ results); the page
// itself is the answer.
export const metadata: Metadata = {
  title: "Delivery & Ordering",
  description: `Minimum order ${formatPrice(MINIMUM_ORDER)}, delivery ${formatPrice(DELIVERY_FEE)} below ${formatPrice(FREE_DELIVERY_FROM)} and free from ${formatPrice(FREE_DELIVERY_FROM)}, cash on delivery across Malta.`,
  alternates: { canonical: "/delivery" },
};

export default function DeliveryPage() {
  return (
    <LegalPage title="Delivery & Ordering" updated="5 December 2026">
      <h2>Where do you deliver?</h2>
      <p>We deliver to every locality in Malta.</p>

      <h2>Is there a minimum order?</h2>
      <p>
        Yes. The minimum order is {formatPrice(MINIMUM_ORDER)} of products, before the delivery fee. The cart tells you how much more
        you need to add.
      </p>

      <h2>How much does delivery cost?</h2>
      <p>
        Delivery is {formatPrice(DELIVERY_FEE)} for orders below {formatPrice(FREE_DELIVERY_FROM)}, and free for orders of{" "}
        {formatPrice(FREE_DELIVERY_FROM)} or more.
      </p>

      <h2>How do I pay?</h2>
      <p>
        You pay in cash when your order is delivered. We never ask for card details online. Prices are in euro.
      </p>

      <h2>Can I change or cancel my order?</h2>
      <p>
        Yes, while it is still pending: for 60 minutes after you place it, you can change the quantities or cancel it from{" "}
        <Link href="/orders">My Orders</Link>. After that, or once we have confirmed it, contact us and we will help.
      </p>

      <h2>Are the prices on the site final?</h2>
      <p>
        Prices and stock are checked again when you place your order. If a price has changed since you added the product to your
        cart, you are shown the new price and asked to confirm before the order is placed.
      </p>

      <h2>Can I return something?</h2>
      <p>
        You can cancel within 14 days of delivery for goods that can be returned. Fresh food, and sealed food or personal-care
        products once opened, can&apos;t be returned. Damaged, faulty or wrong items are always replaced or refunded. The details
        are in our <Link href="/returns">Returns &amp; Refunds</Link> policy.
      </p>

      <h2>What do you sell?</h2>
      <p>
        Nepali and South Asian groceries: rice, lentils, spices, snacks, drinks and household essentials.{" "}
        <Link href="/products">Browse all products</Link> or <Link href="/categories">shop by category</Link>.
      </p>
    </LegalPage>
  );
}
