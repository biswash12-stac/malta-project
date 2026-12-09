import type { Metadata } from "next";
import Link from "next/link";

import LegalPage, { BusinessBlock } from "@/components/legal/LegalPage";
import { BUSINESS, orToBeAdded } from "@/lib/business";

export const metadata: Metadata = {
  title: "Terms & Conditions",
  description: "How ordering, prices, cash on delivery, delivery fees and cancellations work at our grocery shop in Malta.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms & Conditions" updated="1 December 2026">
      <p>These terms apply to every order placed on this website. By placing an order you accept them.</p>

      <h2>Who we are</h2>
      <BusinessBlock
        rows={[
          { label: "Business", value: orToBeAdded(BUSINESS.name) },
          { label: "Address", value: orToBeAdded(BUSINESS.address) },
          { label: "Email", value: orToBeAdded(BUSINESS.email) },
          { label: "Phone", value: orToBeAdded(BUSINESS.phone) },
          // { label: "Company registration", value: orToBeAdded(BUSINESS.registrationNumber) },
          { label: "VAT number", value: orToBeAdded(BUSINESS.vatNumber) },
        ]}
      />

      <h2>Orders and prices</h2>
      <ul>
        <li>Prices are in euro. The price that applies is the one shown when you confirm your order at checkout.</li>
        <li>
          If a price changes while you are checking out, we show you the new price and ask you to confirm before the order is
          placed.
        </li>
        <li>The minimum order is €20, not counting the delivery fee.</li>
        <li>An order is a request to buy. It is accepted when we confirm it. If an item is out of stock, we tell you at checkout.</li>
      </ul>

      <h2>Payment</h2>
      <p>You pay in cash when your order is delivered. We do not take card payments online.</p>

      <h2>Delivery</h2>
      <ul>
        <li>We deliver within Malta.</li>
        <li>Delivery costs €5 for orders under €30 and is free from €30.</li>
        <li>We contact you by phone if there is a problem with the delivery.</li>
      </ul>

      <h2>Changing or cancelling an order</h2>
      <ul>
        <li>
          You can change or cancel an order yourself under <Link href="/orders">My Orders</Link> while it is still pending, within
          60 minutes of placing it.
        </li>
        <li>After that, please contact us as soon as possible and we will do our best to help.</li>
      </ul>

      <h2>Returns and refunds</h2>
      <p>
        See our <Link href="/returns">Returns &amp; Refunds</Link> policy. Nothing in these terms limits your rights as a
        consumer under Maltese and EU law.
      </p>

      <h2>Your data</h2>
      <p>
        How we use your personal data is explained in our <Link href="/privacy">Privacy Policy</Link>.
      </p>

      <h2>Law</h2>
      <p>These terms are governed by the laws of Malta.</p>
    </LegalPage>
  );
}
