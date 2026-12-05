import type { Metadata } from "next";
import Link from "next/link";

import LegalPage, { BusinessBlock } from "@/components/legal/LegalPage";
import { BUSINESS, orToBeAdded } from "@/lib/business";

export const metadata: Metadata = {
  title: "Privacy Policy",
  description: "What personal data our grocery shop in Malta collects, why, how long we keep it, and your rights.",
  alternates: { canonical: "/privacy" },
};

const ANALYTICS_ENABLED = /^G-[A-Z0-9]{4,20}$/.test(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID?.trim() ?? "");

export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="1 December 2026">
      <p>
        This policy explains what personal data we collect when you use this shop, why we collect it, and your rights under
        the EU General Data Protection Regulation (GDPR) and Maltese data protection law.
      </p>

      <h2>Who is responsible for your data</h2>
      <BusinessBlock
        rows={[
          { label: "Business", value: orToBeAdded(BUSINESS.name) },
          { label: "Address", value: orToBeAdded(BUSINESS.address) },
          { label: "Email", value: orToBeAdded(BUSINESS.email) },
        ]}
      />

      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Your account:</strong> username, email address and password. We store the password only in a scrambled
          (hashed) form that cannot be read back.
        </li>
        <li>
          <strong>Your orders:</strong> the name, phone number, delivery address, locality and optional note you enter at
          checkout, and the products, quantities and prices of each order.
        </li>
        <li>
          <strong>Your wishlist and cart:</strong> kept in your own browser, not on our servers, until you place an order.
        </li>
      </ul>

      <h2>Why we use it</h2>
      <ul>
        <li>To create and run your account and keep you signed in.</li>
        <li>To prepare and deliver your orders, contact you about a delivery, and send order and password-reset emails.</li>
        <li>To keep the records the law requires, such as sales records.</li>
      </ul>
      <p>
        The legal bases are the contract with you (your orders and account) and our legal obligations (records). We do not sell
        your data and do not use it for advertising.
      </p>

      <h2>Who processes it for us</h2>
      <ul>
        <li>MongoDB Atlas: stores the shop&apos;s database (accounts and orders).</li>
        <li>Our email provider: sends order and password-reset emails.</li>
        <li>Cloudinary: stores product images. It receives no customer data.</li>
        <li>Our website hosting provider: runs the website.</li>
      </ul>

      <h2>Transfers outside the EU</h2>
      <p>
        Some of these providers may store or process data outside the European Union or European Economic Area. Where that
        happens, the GDPR requires appropriate safeguards, such as the European Commission&apos;s Standard Contractual Clauses.
        You can ask us which providers process your data and where.
      </p>

      <h2>How long we keep it</h2>
      <ul>
        <li>Sign-in sessions end after 7 days.</li>
        <li>
          Accounts and orders are kept until you ask us to delete them, except for the order records we must keep by law for
          tax and accounting purposes.
        </li>
      </ul>

      <h2>Cookies</h2>
      <p>
        We use the cookies needed to keep you signed in securely. They are strictly necessary for the shop to work, so they do not
        need your consent.
      </p>
      {ANALYTICS_ENABLED ? (
        <p>
          With your consent only, we also use Google Analytics to understand how the shop is used (pages visited, device type,
          approximate location). Google Ireland Ltd processes this data for us. No analytics cookies are set until you click
          &quot;Accept&quot;, and you can change your choice at any time with &quot;Cookie settings&quot; at the bottom of every
          page. We use no advertising cookies.
        </p>
      ) : (
        <p>We use no analytics, advertising or tracking cookies, and no third-party embeds.</p>
      )}

      <h2>Your rights</h2>
      <p>
        You can ask for a copy of your data, its correction or deletion, or object to how we use it, by emailing{" "}
        {BUSINESS.email ? <a href={`mailto:${BUSINESS.email}`}>{BUSINESS.email}</a> : "our email address (to be added)"}. If you
        are unhappy with our answer, you can complain to Malta&apos;s data protection authority, the{" "}
        <a href="https://idpc.org.mt" rel="noopener noreferrer" target="_blank">
          Information and Data Protection Commissioner (IDPC)
        </a>
        .
      </p>

      <p className="text-sm text-gray-500">
        See also our <Link href="/terms">Terms &amp; Conditions</Link> and <Link href="/returns">Returns &amp; Refunds</Link>.
      </p>
    </LegalPage>
  );
}
