
import type { OrderStatus, PaymentStatus } from "@/types/order";

export const STATUS_LABELS: Record<OrderStatus, string> = {
  pending: "Pending",
  confirmed: "Confirmed",
  packed: "Packed",
  out_for_delivery: "Out for delivery",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

export const STATUS_DESCRIPTIONS: Record<OrderStatus, string> = {
  pending: "Waiting for the shop to confirm",
  confirmed: "Confirmed by the shop",
  packed: "Packed and ready to go",
  out_for_delivery: "On its way to you",
  delivered: "Delivered",
  cancelled: "Cancelled",
};

// Restrained on purpose: waiting is amber, the steps in progress are neutral, the two ends are
// green and red. The label always says the status; the colour only groups it.
export const STATUS_STYLES: Record<OrderStatus, string> = {
  pending: "bg-amber-50 text-amber-900",
  confirmed: "bg-gray-100 text-gray-800",
  packed: "bg-gray-100 text-gray-800",
  out_for_delivery: "bg-gray-100 text-gray-800",
  delivered: "bg-green-50 text-green-800",
  cancelled: "bg-red-50 text-red-800",
};

export const STATUS_PATH: OrderStatus[] = [
  "pending",
  "confirmed",
  "packed",
  "out_for_delivery",
  "delivered",
];

const NEXT_STATUSES: Record<OrderStatus, readonly OrderStatus[]> = {
  pending: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["out_for_delivery"],
  out_for_delivery: ["delivered"],
  delivered: [],
  cancelled: [],
};

export const nextStatuses = (status: OrderStatus): readonly OrderStatus[] =>
  NEXT_STATUSES[status];

export const isFinalStatus = (status: OrderStatus) =>
  NEXT_STATUSES[status].length === 0;

// Why an order can't be archived, or null when it can. The same rule as the backend's archiveOrder
// (backend/API.md → Admin orders → Archive), which has the final say: only a cancelled order that
// isn't paid, because delivered and paid orders are sales records.
export const orderArchiveBlock = (order: {
  status: OrderStatus;
  paymentStatus: PaymentStatus;
  deletedAt?: string | null;
}): string | null => {
  if (order.deletedAt) return "This order is already archived.";
  if (order.status === "delivered") return "Delivered orders are kept as sales records and can't be archived.";
  if (order.status !== "cancelled") return "Only cancelled orders can be archived. Cancel the order first if it's a test or a mistake.";
  if (order.paymentStatus === "paid") return "A paid order is kept as a sales record and can't be archived.";
  return null;
};

const maltaOffset = (instant: Date) => {
  const name = new Intl.DateTimeFormat("en-US", {
    timeZone: "Europe/Malta",
    timeZoneName: "longOffset",
  })
    .formatToParts(instant)
    .find((part) => part.type === "timeZoneName")?.value;

  return name?.replace("GMT", "") || "+00:00";
};

export const maltaDayRange = (
  day: string,
): { from: string; to: string } | null => {
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(day) ||
    Number.isNaN(Date.parse(`${day}T00:00:00Z`))
  ) {
    return null;
  }

  return {
    from: `${day}T00:00:00.000${maltaOffset(new Date(`${day}T00:00:00Z`))}`,
    to: `${day}T23:59:59.999${maltaOffset(new Date(`${day}T23:59:59Z`))}`,
  };
};

export const PAYMENT_LABELS: Record<PaymentStatus, string> = {
  pending: "Not paid yet",
  paid: "Paid",
  failed: "Failed",
  refunded: "Refunded",
};

const dateTime = new Intl.DateTimeFormat("en-MT", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "Europe/Malta",
});

export const formatDateTime = (iso: string) =>
  dateTime.format(new Date(iso));

const dateOnly = new Intl.DateTimeFormat("en-MT", {
  dateStyle: "medium",
  timeZone: "UTC",
});

export const formatDeliveryDate = (iso: string) =>
  dateOnly.format(new Date(iso));
