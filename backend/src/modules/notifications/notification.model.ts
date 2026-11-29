import { Schema, model, type Types } from "mongoose";

// One email to send, written in the same transaction as the thing it reports (a transactional outbox):
// if the order rolls back, the job never existed. The worker in notification.service.ts sends it.
export const NOTIFICATION_KINDS = ["order-owner", "order-customer"] as const;
export type NotificationKind = (typeof NOTIFICATION_KINDS)[number];

// pending: waiting or retrying. sent: the mail server accepted it. logged: no SMTP configured
// (development), printed instead. skipped: no recipient configured, or the order was cancelled
// first. failed: gave up after the last try.
export const NOTIFICATION_STATUSES = ["pending", "sent", "logged", "skipped", "failed"] as const;
export type NotificationStatus = (typeof NOTIFICATION_STATUSES)[number];

export type Notification = {
  kind: NotificationKind;
  order: Types.ObjectId;
  status: NotificationStatus;
  attempts: number;
  nextAttemptAt: Date;
  claimedBy?: string;
  claimedUntil?: Date;
  lastError?: string; // a short code only, never the provider's message
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
};

const notificationSchema = new Schema<Notification>(
  {
    kind: { type: String, enum: NOTIFICATION_KINDS, required: true },
    order: { type: Schema.Types.ObjectId, ref: "Order", required: true },
    status: { type: String, enum: NOTIFICATION_STATUSES, required: true, default: "pending" },
    attempts: { type: Number, required: true, default: 0 },
    nextAttemptAt: { type: Date, required: true, default: Date.now },
    claimedBy: { type: String },
    claimedUntil: { type: Date },
    lastError: { type: String, maxlength: 40 },
    sentAt: { type: Date },
  },
  { timestamps: true }
);

// One email of each kind per order, whatever retries or reruns happen.
notificationSchema.index({ order: 1, kind: 1 }, { unique: true });
// The worker's query: due pending jobs, oldest first.
notificationSchema.index({ status: 1, nextAttemptAt: 1 });

export const NotificationModel = model<Notification>("Notification", notificationSchema);
