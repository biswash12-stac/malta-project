import Link from "next/link";
import { Suspense } from "react";
import { Building2, FileText, Mail, MapPin, Phone, Receipt } from "lucide-react";

import CurrentYear from "@/components/layout/CurrentYear";
import CookieSettingsButton from "@/components/analytics/CookieSettingsButton";
import { contactLines } from "@/lib/business";
import { SITE_NAME } from "@/lib/site";

// Every link points to a page that exists. Business details come from lib/business.ts and only
// filled-in values are shown: nothing is made up.
const footerGroups = [
  {
    title: "My Account",
    links: [
      { name: "My Account", href: "/account" },
      { name: "Order History", href: "/orders" },
      { name: "Shopping Cart", href: "/cart" },
      { name: "Wishlist", href: "/wishlist" },
    ],
  },
  {
    title: "Help & Legal",
    links: [
      { name: "Delivery & Ordering", href: "/delivery" },
      { name: "Terms & Conditions", href: "/terms" },
      { name: "Privacy Policy", href: "/privacy" },
      { name: "Returns & Refunds", href: "/returns" },
      { name: "Image Credits", href: "/image-credits" },
    ],
  },
  {
    title: "Shop",
    links: [
      { name: "Shop", href: "/products" },
      { name: "Categories", href: "/categories" },
    ],
  },
];

// const ICONS: Record<string, typeof Phone> = {
//   Business: Building2,
//   Address: MapPin,
//   Email: Mail,
//   Phone,
//   "Company registration": FileText,
//   "VAT number": Receipt,
// };

export default function Footer() {
  // Same brand as the header and page titles (lib/site.ts): the business name once set, "HamalBazar" until then.
  const brand = SITE_NAME;
  // const contacts = contactLines();

  return (
    <footer className="w-full">
      <section className="bg-[#1F1A14] py-12 text-gray-300">
        <div className="mx-auto max-w-7xl px-5 md:px-8">
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <Link href="/" className="text-2xl font-extrabold tracking-tight text-white">
                {brand}
                <span className="text-green-500">.</span>
              </Link>

              <p className="mt-4 max-w-xs text-sm leading-6 text-gray-400">
                Nepali and South Asian groceries and everyday essentials, delivered across Malta and Gozo. Pay cash on delivery.
              </p>

              {/* {contacts.length > 0 && (
                <ul className="mt-5 space-y-3 text-xs text-gray-400">
                  {contacts.map(({ label, value }) => {
                    const Icon = ICONS[label] ?? FileText;
                    const body =
                      label === "Email" ? (
                        <a href={`mailto:${value}`} className="hover:text-green-400">
                          {value}
                        </a>
                      ) : label === "Phone" ? (
                        <a href={`tel:${value.replace(/\s+/g, "")}`} className="hover:text-green-400">
                          {value}
                        </a>
                      ) : (
                        <span>{label === "Company registration" || label === "VAT number" ? `${label}: ${value}` : value}</span>
                      );
                    return (
                      <li key={label} className="flex items-start gap-3">
                        <Icon size={15} className="mt-0.5 shrink-0 text-green-500" aria-label={label} />
                        {body}
                      </li>
                    );
                  })}
                </ul>
              )} */}
            </div>

            {footerGroups.map((group) => (
              <div key={group.title}>
                <h3 className="mb-5 text-sm font-bold text-white">{group.title}</h3>
                <ul className="space-y-3">
                  {group.links.map((link) => (
                    <li key={link.name}>
                      <Link href={link.href} className="text-xs text-gray-400 transition-colors hover:text-green-400">
                        {link.name}
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="mt-12 border-t border-white/10 pt-7">
            <p className="text-center text-xs text-gray-400">
              © <Suspense fallback={null}><CurrentYear /></Suspense> {brand}. All rights reserved.{" "}
              <CookieSettingsButton className="ml-2 underline hover:text-green-400" />
            </p>
          </div>
        </div>
      </section>
    </footer>
  );
}
