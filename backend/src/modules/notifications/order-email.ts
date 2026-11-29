// The text of the two order emails, built from the stored order (prices are the snapshots the customer
// was charged). Plain text, like the other emails. Only what each reader needs: the customer sees their
// own order; the owner also gets the contact details needed to deliver it.
import { env } from "../../config/env.js";

export type OrderForEmail = {
  orderNumber: string;
  items: { nameSnapshot: string; unitSnapshot: string; priceSnapshot: number; qty: number }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: string;
  delivery: { name: string; phone: string; address: string; locality: string; note?: string };
  createdAt: Date;
};

const euro = new Intl.NumberFormat("en-IE", { style: "currency", currency: "EUR" });
const money = (cents: number) => euro.format(cents / 100);
const PAYMENT_LABELS: Record<string, string> = { COD: "Cash on delivery" };
const placedAt = (date: Date) =>
  new Intl.DateTimeFormat("en-GB", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Europe/Malta",
  }).format(date);

const summary = (order: OrderForEmail): string[] => [
  ...order.items.map(
    (item) =>
      `  ${item.qty} × ${item.nameSnapshot} (${item.unitSnapshot}) at ${money(item.priceSnapshot)} = ${money(item.priceSnapshot * item.qty)}`
  ),
  "",
  `Subtotal: ${money(order.subtotal)}`,
  `Delivery: ${order.deliveryFee === 0 ? "Free" : money(order.deliveryFee)}`,
  `Total: ${money(order.total)}`,
  `Payment: ${PAYMENT_LABELS[order.paymentMethod] ?? order.paymentMethod}`,
];

const deliveryLines = (order: OrderForEmail): string[] => [
  `  ${order.delivery.name}`,
  `  ${order.delivery.address}, ${order.delivery.locality}`,
];

export const customerOrderEmail = (order: OrderForEmail) => ({
  subject: `Your order ${order.orderNumber} has been received`,
  text: [
    `Thank you for your order. We've received order ${order.orderNumber} (placed ${placedAt(order.createdAt)}).`,
    "",
    ...summary(order),
    "",
    "Delivery to:",
    ...deliveryLines(order),
    "",
    "Please have the total ready in cash when your order arrives.",
    `You can follow your order at ${env.CLIENT_URL}/orders`,
  ].join("\n"),
});

export const ownerOrderEmail = (order: OrderForEmail, customerEmail: string) => ({
  subject: `New order ${order.orderNumber}: ${money(order.total)}`,
  text: [
    `A new order was placed on ${placedAt(order.createdAt)}.`,
    "",
    ...summary(order),
    "",
    "Deliver to:",
    ...deliveryLines(order),
    `  Phone: ${order.delivery.phone}`,
    `  Email: ${customerEmail}`,
    ...(order.delivery.note ? [`  Note: ${order.delivery.note}`] : []),
    "",
    `Manage it at ${env.CLIENT_URL}/admin/orders`,
  ].join("\n"),
});
