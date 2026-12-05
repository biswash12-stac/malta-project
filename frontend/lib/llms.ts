// /llms.txt: a short plain-text guide to the shop for AI assistants and answer engines (llmstxt.org
// format). Only facts the site already enforces or states: the delivery rules come from lib/delivery.ts
// (copied from the backend), the 60-minute change window and 14-day return right from the order rules
// and the returns policy. No opening hours, delivery times, reviews or business details are invented.
import { DELIVERY_FEE, FREE_DELIVERY_FROM, MINIMUM_ORDER } from "./delivery.ts";

const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

export const buildLlmsTxt = ({
  siteName,
  siteUrl,
  categories,
}: {
  siteName: string;
  siteUrl: string;
  categories: { name: string; slug: string }[];
}): string => {
  const url = (path: string) => `${siteUrl}${path}`;
  const lines = [
    `# ${siteName}`,
    "",
    `> ${siteName} is an online shop for Nepali and South Asian groceries, spices, snacks, drinks and household essentials, delivered across Malta. Prices are in euro and orders are paid cash on delivery.`,
    "",
    "## Ordering and delivery",
    "",
    "- Delivery area: all of Malta.",
    `- Minimum order: ${euro(MINIMUM_ORDER)} of products.`,
    `- Delivery: ${euro(DELIVERY_FEE)} below ${euro(FREE_DELIVERY_FROM)}; free from ${euro(FREE_DELIVERY_FROM)}.`,
    "- Payment: cash on delivery only. No card details are taken online.",
    "- Changes: a pending order can be changed or cancelled from the customer's account within 60 minutes of placing it.",
    "- Returns: a 14-day right to cancel for goods that can be returned; fresh food and opened sealed products are excepted. Damaged or wrong items are replaced or refunded.",
    "- Prices and stock on the site are checked again by the shop when an order is placed.",
    "",
    "## Pages",
    "",
    `- [All products](${url("/products")}): the full catalogue with prices and availability`,
    `- [Delivery & ordering questions](${url("/delivery")}): minimum order, delivery fee, payment, changes and cancellation`,
    `- [Returns & refunds](${url("/returns")})`,
    `- [Terms & conditions](${url("/terms")})`,
    `- [Privacy policy](${url("/privacy")})`,
    `- [Sitemap](${url("/sitemap.xml")}): every product and category page`,
  ];
  if (categories.length > 0) {
    lines.push("", "## Categories", "");
    for (const c of categories) lines.push(`- [${c.name}](${url(`/products?category=${encodeURIComponent(c.slug)}`)})`);
  }
  return `${lines.join("\n")}\n`;
};
