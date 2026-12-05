// Checkout lines carry the unit price the customer was shown (R-09). Tests that aren't about price
// changes "show" each product's current price, so their own assertions stay exactly as they were.
// Lines that already have a price, or whose productId isn't a valid id, are left for the API to judge.
import mongoose from "mongoose";

export const withShownPrices = async (body: unknown): Promise<unknown> => {
  if (!body || typeof body !== "object" || !Array.isArray((body as { items?: unknown }).items)) {
    return body;
  }
  const items = await Promise.all(
    (body as { items: unknown[] }).items.map(async (item) => {
      if (!item || typeof item !== "object" || "price" in item) return item;
      const id = (item as { productId?: unknown }).productId;
      if (typeof id !== "string" || !mongoose.isValidObjectId(id)) return item;
      const product = await mongoose.connection
        .collection("products")
        .findOne(
          { _id: new mongoose.Types.ObjectId(id) },
          { projection: { price: 1, offerPrice: 1 } }
        );
      // A product that no longer exists was still shown at some price; availability is checked first.
      return { ...item, price: product ? (product.offerPrice ?? product.price) : 1 };
    })
  );
  return { ...body, items };
};
