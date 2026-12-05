"use client";

// Checkout: POST /orders (backend/API.md → Orders). Login required; cash on delivery only.
// The request carries product ids, quantities, the prices shown (compared, never charged: a change is a
// 409 PRICES_CHANGED to confirm) and the delivery details. The backend prices every item, applies the
// €20 minimum and the delivery fee, and checks stock in one transaction.

import { useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import ProductImage from "@/components/ui/ProductImage";
import {
  ArrowLeft,
  ArrowRight,
  ShoppingBag,
  MapPin,
  Truck,
  CreditCard,
  ShieldCheck,
  CheckCircle,
  LogIn,
  PackageSearch,
} from "lucide-react";

import { useAuth } from "@/context/AuthContext";
import { ApiError, apiErrorMessage } from "@/lib/api/client";
import {
  applyCurrentPrices,
  buildDeliveryNote,
  buildPlaceOrderInput,
  createIdempotencyKeys,
  isPricesChanged,
  itemsUnavailableMessage,
  NOTE_MAX_LENGTH,
  pricesChangedMessage,
} from "@/lib/checkout";
import { deliveryPreview } from "@/lib/delivery";
import { formatPrice } from "@/lib/money";
import {
  clearCart,
  getCart,
  getCartSnapshot,
  getEmptyCartSnapshot,
  saveCart,
  subscribeToShopStorage,
} from "@/lib/shop-storage";
import { placeOrder } from "@/services/order.services";
import type { ItemsUnavailableDetails, MinimumOrderDetails } from "@/types/order";

const isItemsUnavailable = (details: unknown): details is ItemsUnavailableDetails =>
  typeof details === "object" && details !== null && Array.isArray((details as ItemsUnavailableDetails).items);

const isMinimumOrder = (details: unknown): details is MinimumOrderDetails =>
  typeof details === "object" && details !== null && typeof (details as MinimumOrderDetails).minimum === "number";

export default function CheckoutPage() {
  const router = useRouter();
  const { user, isLoading } = useAuth();

  const cart = useSyncExternalStore(subscribeToShopStorage, getCartSnapshot, getEmptyCartSnapshot);

  const [customerName, setCustomerName] = useState<string | undefined>();
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [locality, setLocality] = useState("");
  const [instructions, setInstructions] = useState("");
  const [time, setTime] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  // Stock problems from the backend: what's left of each product.
  const [unavailable, setUnavailable] = useState<ItemsUnavailableDetails["items"]>([]);

  const idempotencyKeys = useRef(createIdempotencyKeys());
  const [placedOrderId, setPlacedOrderId] = useState<string | null>(null);

  const customerNameValue = customerName ?? user?.username ?? "";

  // An estimate from the prices stored in the cart; the backend's response is what counts.
  const subtotal = cart.reduce((total, item) => total + item.price * item.quantity, 0);
  const preview = deliveryPreview(subtotal);
  const noteLength = buildDeliveryNote({ time, instructions })?.length ?? 0;

  const handlePlaceOrder = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isSubmitting) return;
    setError("");
    setUnavailable([]);

    const currentCart = getCart();
    if (currentCart.length === 0) {
      setError("Your cart is empty. Please add products before checkout.");
      return;
    }
    if (!customerNameValue.trim() || !phone.trim() || !address.trim() || !locality.trim()) {
      setError("Please complete all required delivery details.");
      return;
    }
    if (!/^\+?\d{7,15}$/.test(phone.replace(/[\s()-]/g, ""))) {
      setError("Please enter a valid phone number (7 to 15 digits).");
      return;
    }
    if (noteLength > NOTE_MAX_LENGTH) {
      setError(
        `The preferred time and instructions are too long together (${noteLength} of ${NOTE_MAX_LENGTH} characters). Please shorten them.`
      );
      return;
    }

    const input = buildPlaceOrderInput(currentCart, {
      name: customerNameValue,
      phone,
      address,
      locality,
      time,
      instructions,
    });

    setIsSubmitting(true);
    try {
      const order = await placeOrder(input, idempotencyKeys.current.current());
      idempotencyKeys.current.reset();
      // Show "placed" first: clearing the cart would otherwise flash the empty-cart screen.
      setPlacedOrderId(order._id);
      clearCart();
      router.push(`/order-confirmation?order=${encodeURIComponent(order._id)}`);
      return;
    } catch (err) {
      if (err instanceof ApiError && err.code === "ITEMS_UNAVAILABLE" && isItemsUnavailable(err.details)) {
        setUnavailable(err.details.items);
        setError(itemsUnavailableMessage(err.details.items));
      } else if (err instanceof ApiError && err.code === "PRICES_CHANGED" && isPricesChanged(err.details)) {
        // Nothing was ordered. The cart takes today's prices, so the summary shows the total to confirm;
        // pressing Place Order again sends them (same checkout key) and the server checks them again.
        saveCart(applyCurrentPrices(getCart(), err.details.items));
        setError(pricesChangedMessage(err.details, currentCart));
      } else if (err instanceof ApiError && err.code === "MINIMUM_ORDER_NOT_MET" && isMinimumOrder(err.details)) {
        setError(
          `The minimum order is ${formatPrice(err.details.minimum)}. At today's prices your items come to ${formatPrice(err.details.subtotal)}.`
        );
      } else if (err instanceof ApiError && err.code === "IDEMPOTENCY_KEY_REUSED") {
        // An earlier attempt of this checkout was placed (its answer was lost) with other details.
        idempotencyKeys.current.reset();
        setError(
          "An earlier attempt to place this order may already have gone through. Please check My Orders before placing it again."
        );
      } else if (err instanceof ApiError && err.status === 401) {
        setError("Your session has ended. Please log in again; your cart is kept.");
      } else if (err instanceof ApiError && err.code === "NETWORK_ERROR") {
        // Retrying reuses the same Idempotency-Key, so a retry can't place the order twice.
        setError("We couldn't reach the shop. Check your connection and try again; you won't be charged twice.");
      } else {
        setError(apiErrorMessage(err));
      }
    }
    setIsSubmitting(false);
  };

  // Sets each unavailable product to what's left (removing it when nothing is).
  const applyAvailableQuantities = () => {
    const left = new Map(unavailable.map(({ productId, available }) => [productId, available]));
    saveCart(
      getCart()
        .map((item) => (left.has(item.id) ? { ...item, quantity: Math.min(item.quantity, left.get(item.id) ?? 0) } : item))
        .filter((item) => item.quantity > 0)
    );
    setUnavailable([]);
    setError("");
  };

  if (placedOrderId) {
    return (
      <main className="flex min-h-[75vh] items-center justify-center bg-[#FBF7EF] px-5 py-16" aria-busy="true">
        <div className="text-center">
          <div className="mx-auto h-10 w-10 animate-spin rounded-full border-4 border-gray-200 border-t-green-700" />
          <p className="mt-4 text-sm text-gray-600">Order placed. Opening your confirmation...</p>
          <Link
            href={`/order-confirmation?order=${encodeURIComponent(placedOrderId)}`}
            className="mt-3 inline-block text-sm font-semibold text-green-700 hover:underline"
          >
            View my order
          </Link>
        </div>
      </main>
    );
  }

  if (cart.length === 0) {
    return (
      <main className="flex min-h-[75vh] items-center justify-center bg-[#FBF7EF] px-5 py-16">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#35C477]/10 text-green-700">
            <ShoppingBag size={36} />
          </div>
          <h1 className="text-3xl font-bold text-[#1F1A14]">Your cart is empty.</h1>
          <p className="mt-3 text-sm leading-7 text-gray-600">
            Add some products to your shopping cart before proceeding to checkout.
          </p>
          <Link
            href="/products"
            className="mt-7 inline-flex items-center gap-2 rounded-xl bg-[#1F1A14] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-green-800"
          >
            Start Shopping
            <ArrowRight size={17} />
          </Link>
        </div>
      </main>
    );
  }

  if (isLoading) return null;

  // Orders need an account (backend: login required). The cart stays in this browser meanwhile.
  if (!user) {
    return (
      <main className="flex min-h-[75vh] items-center justify-center bg-[#FBF7EF] px-5 py-16">
        <div className="max-w-md text-center">
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#35C477]/10 text-green-700">
            <LogIn size={34} />
          </div>
          <h1 className="text-3xl font-bold text-[#1F1A14]">Log in to check out</h1>
          <p className="mt-3 text-sm leading-7 text-gray-600">
            You need an account to place an order. Your cart will be waiting for you.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <Link
              href="/login?next=/checkout"
              className="inline-flex items-center gap-2 rounded-xl bg-[#1F1A14] px-6 py-3.5 text-sm font-semibold text-white transition hover:bg-green-800"
            >
              Log In
              <ArrowRight size={17} />
            </Link>
            <Link
              href="/register?next=/checkout"
              className="inline-flex items-center gap-2 rounded-xl border border-gray-200 bg-white px-6 py-3.5 text-sm font-semibold text-gray-700 transition hover:border-green-700"
            >
              Create Account
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const unavailableById = new Map(unavailable.map((item) => [item.productId, item.available]));

  return (
    <main className="min-h-screen bg-[#FBF7EF] text-[#1F1A14]">
      <section className="bg-[#1F1A14] px-5 py-12 text-white sm:px-8 sm:py-14">
        <div className="mx-auto max-w-7xl">
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.3em] text-[#35C477]">Almost there</p>
          <h1 className="text-4xl font-bold tracking-tight sm:text-5xl">
            Checkout<span className="text-[#35C477]">.</span>
          </h1>
          <p className="mt-3 text-sm text-gray-400">Complete your details and place your order.</p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-5 py-10 sm:px-8 lg:py-14">
        <Link
          href="/cart"
          className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-gray-600 transition hover:text-green-800"
        >
          <ArrowLeft size={17} />
          Back to Cart
        </Link>

        <form onSubmit={handlePlaceOrder} noValidate>
          <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-[1fr_380px]">
            <div className="space-y-6">
              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-6 flex items-center gap-3">
                  <div className="rounded-xl bg-[#35C477]/10 p-3 text-green-700">
                    <MapPin size={21} />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#1F1A14]">Delivery Information</h2>
                    <p className="mt-1 text-xs text-gray-600">We deliver anywhere in Malta.</p>
                  </div>
                </div>

                <div className="grid gap-5 sm:grid-cols-2">
                  <FormField label="Full Name" htmlFor="checkout-name" required>
                    <input
                      id="checkout-name"
                      type="text"
                      value={customerNameValue}
                      onChange={(event) => setCustomerName(event.target.value)}
                      placeholder="Enter your full name"
                      autoComplete="name"
                      maxLength={100}
                      required
                      className="checkout-input"
                    />
                  </FormField>

                  <FormField label="Phone Number" htmlFor="checkout-phone" required>
                    <input
                      id="checkout-phone"
                      type="tel"
                      value={phone}
                      onChange={(event) => setPhone(event.target.value)}
                      placeholder="7912 3456"
                      autoComplete="tel"
                      maxLength={30}
                      required
                      className="checkout-input"
                    />
                  </FormField>

                  <FormField label="Locality" htmlFor="checkout-locality" required>
                    <input
                      id="checkout-locality"
                      type="text"
                      value={locality}
                      onChange={(event) => setLocality(event.target.value)}
                      placeholder="Birkirkara, Sliema, Mosta..."
                      autoComplete="address-level2"
                      maxLength={100}
                      required
                      className="checkout-input"
                    />
                  </FormField>

                  <div className="text-xs leading-5 text-gray-600 sm:self-end sm:pb-3">
                    Order updates are linked to your account ({user.email}).
                  </div>

                  <div className="sm:col-span-2">
                    <FormField label="Full Delivery Address" htmlFor="checkout-address" required>
                      <textarea
                        id="checkout-address"
                        value={address}
                        onChange={(event) => setAddress(event.target.value)}
                        placeholder="House name or number, street, flat..."
                        rows={3}
                        autoComplete="street-address"
                        maxLength={300}
                        required
                        className="checkout-input resize-none"
                      />
                    </FormField>
                  </div>

                  <div className="sm:col-span-2">
                    <FormField label="Preferred Delivery Time (Optional)" htmlFor="checkout-time">
                      <input
                        id="checkout-time"
                        type="text"
                        value={time}
                        onChange={(event) => setTime(event.target.value)}
                        placeholder="e.g. weekdays after 6pm"
                        autoComplete="off"
                        maxLength={200}
                        className="checkout-input"
                      />
                    </FormField>
                  </div>

                  <div className="sm:col-span-2">
                    <FormField label="Delivery Instructions (Optional)" htmlFor="checkout-instructions">
                      <textarea
                        id="checkout-instructions"
                        value={instructions}
                        onChange={(event) => setInstructions(event.target.value)}
                        placeholder="Any special instructions for delivery?"
                        rows={2}
                        maxLength={NOTE_MAX_LENGTH}
                        className="checkout-input resize-none"
                      />
                    </FormField>
                    <p
                      className={`mt-1 text-right text-xs ${noteLength > NOTE_MAX_LENGTH ? "text-red-700" : "text-gray-600"}`}
                    >
                      Time and instructions: {noteLength}/{NOTE_MAX_LENGTH}
                    </p>
                  </div>
                </div>
              </section>

              <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm sm:p-7">
                <div className="mb-6 flex items-center gap-3">
                  <div className="rounded-xl bg-[#35C477]/10 p-3 text-green-700">
                    <CreditCard size={21} />
                  </div>
                  <div>
                    <h2 className="text-lg font-bold text-[#1F1A14]">Payment Method</h2>
                    <p className="mt-1 text-xs text-gray-600">Currently available payment option.</p>
                  </div>
                </div>

                <div className="flex items-start gap-3 rounded-xl border border-green-700 bg-[#35C477]/5 p-4">
                  <input type="radio" checked readOnly aria-label="Cash on Delivery" className="mt-1 accent-green-700" />
                  <div>
                    <p className="text-sm font-semibold text-[#1F1A14]">Cash on Delivery</p>
                    <p className="mt-1 text-xs leading-5 text-gray-600">
                      Pay in cash when your order is delivered to your address.
                    </p>
                  </div>
                </div>

                <div className="mt-5 flex items-start gap-2 rounded-lg bg-gray-50 p-3 text-xs leading-5 text-gray-600">
                  <ShieldCheck size={17} className="mt-0.5 shrink-0 text-green-700" />
                  You will pay the total amount when your order arrives. No online payment is required.
                </div>
              </section>
            </div>

            <aside className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm lg:sticky lg:top-28 sm:p-6">
              <h2 className="text-xl font-bold text-[#1F1A14]">Your Order</h2>
              <p className="mt-1 text-xs text-gray-600">{cart.length} different product(s)</p>

              <div className="mt-6 max-h-[350px] space-y-4 overflow-y-auto">
                {cart.map((item) => {
                  const left = unavailableById.get(item.id);
                  return (
                    <div key={item.id} className="flex gap-3">
                      <div className="relative flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-50">
                        {item.image ? (
                          <ProductImage src={item.image} alt={item.name} sizes="64px" className="object-cover" />
                        ) : (
                          <PackageSearch size={24} className="text-gray-300" aria-hidden="true" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-sm font-semibold text-[#1F1A14]">{item.name}</p>
                        <p className="mt-1 text-xs text-gray-600">Quantity: {item.quantity}</p>
                        {left !== undefined && (
                          <p className="mt-1 text-xs font-semibold text-red-700">
                            {left === 0 ? "Out of stock" : `Only ${left} available`}
                          </p>
                        )}
                        <p className="mt-1 text-sm font-bold text-green-700">
                          {formatPrice(item.price * item.quantity)}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 space-y-4 border-t border-gray-100 pt-5 text-sm">
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">Subtotal</span>
                  <span className="font-semibold text-[#1F1A14]">{formatPrice(subtotal)}</span>
                </div>
                <div className="flex justify-between gap-3">
                  <span className="text-gray-600">Delivery</span>
                  <span className="font-semibold text-[#1F1A14]">
                    {preview.fee === 0 ? "Free" : formatPrice(preview.fee)}
                  </span>
                </div>
                <div className="flex justify-between gap-3 border-t border-gray-100 pt-5">
                  <span className="font-bold text-[#1F1A14]">Estimated Total</span>
                  <span className="text-xl font-bold text-green-700">{formatPrice(preview.total)}</span>
                </div>
                <p className="text-xs leading-5 text-gray-600">
                  Prices are confirmed when you place the order. Delivery is free from €30, €5 below. Minimum order
                  €20.
                </p>
              </div>

              {!preview.meetsMinimum && (
                <p role="status" className="mt-5 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
                  The minimum order is €20.00. Add {formatPrice(preview.shortOfMinimum)} more to place your order.
                </p>
              )}

              {error && (
                <div role="alert" className="mt-5 rounded-lg bg-red-50 p-3 text-sm text-red-700">
                  <p>{error}</p>
                  {unavailable.length > 0 && (
                    <button
                      type="button"
                      onClick={applyAvailableQuantities}
                      className="mt-3 rounded-lg bg-white px-3 py-2 text-xs font-semibold text-red-700 ring-1 ring-red-200 transition hover:bg-red-100"
                    >
                      Update my cart to what&apos;s available
                    </button>
                  )}
                </div>
              )}

              <button
                type="submit"
                disabled={isSubmitting || !preview.meetsMinimum}
                className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#1F1A14] px-5 py-4 text-sm font-bold text-white transition hover:bg-green-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? (
                  "Placing Order..."
                ) : (
                  <>
                    Place Order
                    <ArrowRight size={17} />
                  </>
                )}
              </button>

              <p className="mt-3 text-center text-xs leading-5 text-gray-600">
                By placing your order you agree to our{" "}
                <Link href="/terms" className="font-medium text-green-800 underline">
                  Terms &amp; Conditions
                </Link>{" "}
                and{" "}
                <Link href="/returns" className="font-medium text-green-800 underline">
                  Returns policy
                </Link>
                . See our{" "}
                <Link href="/privacy" className="font-medium text-green-800 underline">
                  Privacy Policy
                </Link>{" "}
                for how we use your details.
              </p>

              <p className="mt-3 flex items-center justify-center gap-2 text-center text-xs text-gray-600">
                <CheckCircle size={14} className="text-green-700" />
                Pay when your order is delivered.
              </p>
            </aside>
          </div>
        </form>

        <div className="mt-8 flex items-start gap-3 rounded-xl border border-[#35C477]/20 bg-[#35C477]/5 p-4">
          <Truck size={20} className="mt-0.5 shrink-0 text-green-700" />
          <div>
            <p className="text-sm font-semibold text-[#1F1A14]">Delivery Information</p>
            <p className="mt-1 text-xs leading-5 text-gray-600">
              Your order starts as pending. We confirm it, pack it and let you know when it&apos;s on its way; you can
              follow it in My Orders.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}

function FormField({
  label,
  htmlFor,
  required,
  children,
}: {
  label: string;
  htmlFor: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={htmlFor} className="mb-2 block text-sm font-semibold text-gray-700">
        {label}
        {required && <span className="ml-1 text-red-700">*</span>}
      </label>
      {children}
    </div>
  );
}
