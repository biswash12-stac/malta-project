import type { Metadata } from "next";
import Link from "next/link";

import LegalPage from "@/components/legal/LegalPage";
import { BUSINESS } from "@/lib/business";

export const metadata: Metadata = {
  title: "Returns & Refunds",
  description: "Your right to return goods bought online in Malta, what cannot be returned, and how refunds work.",
  alternates: { canonical: "/returns" },
};

export default function ReturnsPage() {
  const contact = BUSINESS.email ? <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> : "our email address (to be added)";
  return (
    <LegalPage title="Returns & Refunds" updated="1 December 2026">
      <h2>Your 14-day right to cancel</h2>
      <p>
        As a consumer in the EU, you can cancel your purchase within 14 days of receiving the goods, without giving a reason, for
        goods that can be returned (see the exceptions below). To do so, tell us within those 14 days by emailing {contact}, and
        return the goods unused and in their original packaging within 14 days of telling us.
      </p>

      <h2>What cannot be returned</h2>
      <ul>
        <li>Fresh and perishable food, such as fruit, vegetables and eggs, and other goods that spoil or expire quickly.</li>
        <li>Food and personal-care products sealed for health or hygiene reasons, once the seal has been opened.</li>
      </ul>

      <h2>Damaged, faulty or wrong items</h2>
      <p>
        If something arrives damaged, faulty or is not what you ordered, please check your order when it is delivered and tell us
        the same day if you can, by phone or at {contact}. We will replace the item or refund it. This applies to every product,
        including fresh food.
      </p>

      <h2>Refunds</h2>
      <ul>
        <li>As orders are paid in cash on delivery, refunds are made in cash, or by bank transfer if you prefer.</li>
        <li>We refund within 14 days of receiving your cancellation, or of receiving the returned goods back.</li>
        <li>For a full cancellation, the delivery fee you paid is refunded too.</li>
      </ul>

      <p className="text-sm text-gray-500">
        See also our <Link href="/terms">Terms &amp; Conditions</Link>. Your statutory rights as a consumer are not affected.
      </p>
    </LegalPage>
  );
}
