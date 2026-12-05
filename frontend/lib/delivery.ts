// Delivery rules, copied from backend/src/modules/orders/order.service.ts (MIN_ORDER_CENTS,
// FREE_DELIVERY_FROM_CENTS, DELIVERY_FEE_CENTS). This is a PREVIEW only: the backend works out the
// real subtotal, fee and total when the order is placed, and its order response is what counts.
export const MINIMUM_ORDER = 2000; // €20.00 subtotal
export const FREE_DELIVERY_FROM = 3000; // €30.00
export const DELIVERY_FEE = 500; // €5.00 below €30.00

export type DeliveryPreview = {
  fee: number;
  total: number;
  meetsMinimum: boolean;
  shortOfMinimum: number; // cents still needed for the minimum
  shortOfFreeDelivery: number; // cents still needed for free delivery
};

export const deliveryPreview = (subtotal: number): DeliveryPreview => {
  const fee = subtotal >= FREE_DELIVERY_FROM ? 0 : DELIVERY_FEE;
  return {
    fee,
    total: subtotal + fee,
    meetsMinimum: subtotal >= MINIMUM_ORDER,
    shortOfMinimum: Math.max(0, MINIMUM_ORDER - subtotal),
    shortOfFreeDelivery: Math.max(0, FREE_DELIVERY_FROM - subtotal),
  };
};
