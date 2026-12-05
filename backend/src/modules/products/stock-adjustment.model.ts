import { Schema, model, type Types } from "mongoose";

// One admin stock change (PATCH /products/:id with stock), written in the same transaction as the
// guarded stock write, so a refused or failed change leaves no entry. Orders change stock too; those
// changes are recorded on the orders themselves (items and statusHistory), not here.
export type StockAdjustment = {
  product: Types.ObjectId;
  before: number;
  after: number;
  change: number; // after - before
  reason: string | null; // optional, typed by the admin
  by: Types.ObjectId; // the admin
  createdAt: Date;
};

const stockAdjustmentSchema = new Schema<StockAdjustment>(
  {
    product: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    before: { type: Number, required: true },
    after: { type: Number, required: true },
    change: { type: Number, required: true },
    reason: { type: String, default: null, trim: true, maxlength: 200 },
    by: { type: Schema.Types.ObjectId, ref: "User", required: true },
  },
  // An audit record is never edited, so it has no updatedAt.
  { timestamps: { createdAt: true, updatedAt: false } }
);

// A product's history, newest first (GET /admin/products/:id/stock-history).
stockAdjustmentSchema.index({ product: 1, createdAt: -1, _id: -1 });

export const StockAdjustmentModel = model<StockAdjustment>(
  "StockAdjustment",
  stockAdjustmentSchema
);
