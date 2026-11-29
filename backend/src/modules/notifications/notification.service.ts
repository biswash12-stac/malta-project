// Sends the order emails written by checkout (notification.model.ts). Checkout never waits for this:
// it only wakes the worker after its transaction has committed. Each job is claimed with one atomic
// update, so parallel runs (or several API instances) never send the same job twice; a claim expires,
// so a crashed worker's job is picked up later. A job counts as sent only when the mail server accepted
// it. Delivery is at least once: a crash between the server's acceptance and the status update (a
// few milliseconds) can repeat that one email.
import { randomUUID } from "node:crypto";
import type { ClientSession, Types } from "mongoose";
import { env } from "../../config/env.js";
import { logger } from "../../utils/logger.js";
import { mailer } from "../../utils/mailer.js";
import { OrderModel } from "../orders/order.model.js";
import { UserModel } from "../users/user.model.js";
import {
  NOTIFICATION_KINDS,
  NotificationModel,
  type Notification,
  type NotificationStatus,
} from "./notification.model.js";
import { customerOrderEmail, ownerOrderEmail, type OrderForEmail } from "./order-email.js";

export const MAX_ATTEMPTS = 8;
// Wait after the 1st, 2nd, … failed attempt; the last value repeats (about 1 day in total).
const BACKOFF_MS = [1, 5, 15, 60, 360].map((minutes) => minutes * 60_000);
// Longer than one send can take (the SMTP timeouts add up to under 40 seconds).
const CLAIM_MS = 2 * 60_000;
const MAX_PER_RUN = 100;
const SWEEP_EVERY_MS = 60_000;

// Inside the order's transaction: the jobs exist exactly when the order does.
export const createOrderNotifications = async (orderId: Types.ObjectId, session: ClientSession) => {
  await NotificationModel.insertMany(
    NOTIFICATION_KINDS.map((kind) => ({ kind, order: orderId })),
    { session }
  );
};

type RunResult = {
  sent: number;
  retrying: number;
  failed: number;
  skipped: number;
  logged: number;
};
type Outcome = { status: NotificationStatus; error?: string; countsAttempt: boolean };

// A short, safe code for the log and the job: never the provider's message, which can echo settings.
const errorCode = (err: unknown): string => {
  const code = (err as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^[A-Z][A-Z0-9_]{1,30}$/.test(code) ? code : "SEND_FAILED";
};

const deliver = async (job: Notification, ownerEmail: string): Promise<Outcome> => {
  const order = await OrderModel.findById(job.order)
    .select(
      "orderNumber status items subtotal deliveryFee total paymentMethod delivery createdAt user"
    )
    .lean();
  if (!order) return { status: "failed", error: "ORDER_MISSING", countsAttempt: false };
  // "Your order has been received" would be wrong now. Checked before sending, so a cancellation in
  // the moments between this check and the mail server's answer can still let one through.
  if (order.status === "cancelled") {
    return { status: "skipped", error: "ORDER_CANCELLED", countsAttempt: false };
  }
  const customer = await UserModel.findById(order.user).select("email").lean();
  const view = order as unknown as OrderForEmail;

  let to: string | undefined;
  let content: { subject: string; text: string } | undefined;
  if (job.kind === "order-owner") {
    to = ownerEmail || undefined;
    if (to) content = ownerOrderEmail(view, customer?.email ?? "not available");
  } else {
    to = customer?.email;
    if (to) content = customerOrderEmail(view);
  }
  if (!to || !content) return { status: "skipped", error: "NO_RECIPIENT", countsAttempt: false };

  try {
    const result = await mailer.send({ to, ...content });
    if (result.delivered) return { status: "sent", countsAttempt: true };
    if (result.simulated) return { status: "logged", countsAttempt: true };
    return { status: "pending", error: "NOT_ACCEPTED", countsAttempt: true };
  } catch (err) {
    return { status: "pending", error: errorCode(err), countsAttempt: true };
  }
};

// Sends every due job once. Safe to run in parallel with itself and on several instances.
// The time is read afresh for each job: a long run (slow mail server, many jobs) must not hand later
// jobs a claim that has already run out, which would let another run send the same email. Tests can
// fix the time (now) or drive it (clock); when both are given, clock wins and now is ignored.
export const processDueNotifications = async ({
  now,
  clock = now ? () => now : () => new Date(),
  ownerEmail = env.ORDER_NOTIFY_EMAIL,
}: { now?: Date; clock?: () => Date; ownerEmail?: string } = {}): Promise<RunResult> => {
  const worker = randomUUID();
  const result: RunResult = { sent: 0, retrying: 0, failed: 0, skipped: 0, logged: 0 };

  for (let i = 0; i < MAX_PER_RUN; i++) {
    const claimedAt = clock();
    const job = await NotificationModel.findOneAndUpdate(
      {
        status: "pending",
        nextAttemptAt: { $lte: claimedAt },
        $or: [{ claimedUntil: { $exists: false } }, { claimedUntil: { $lte: claimedAt } }],
      },
      { $set: { claimedBy: worker, claimedUntil: new Date(claimedAt.getTime() + CLAIM_MS) } },
      { sort: { nextAttemptAt: 1 }, returnDocument: "after" }
    ).lean();
    if (!job) break;

    const outcome = await deliver(job, ownerEmail);
    const attempts = job.attempts + (outcome.countsAttempt ? 1 : 0);
    let status = outcome.status;
    if (status === "pending" && attempts >= MAX_ATTEMPTS) status = "failed";

    const update: Record<string, unknown> = { status, attempts };
    if (status === "sent") update.sentAt = new Date();
    if (outcome.error) update.lastError = outcome.error;
    if (status === "pending") {
      update.nextAttemptAt = new Date(
        clock().getTime() + BACKOFF_MS[Math.min(attempts, BACKOFF_MS.length) - 1]!
      );
    }
    // Only while this worker still holds the claim; otherwise another run owns the job now.
    const { matchedCount } = await NotificationModel.updateOne(
      { _id: job._id, claimedBy: worker },
      { $set: update, $unset: { claimedBy: "", claimedUntil: "" } }
    );
    if (matchedCount === 0) {
      logger.warn({
        msg: "Order email claim was lost before its result was saved; another run owns the job",
        // "sent" here means this run's email was accepted, so the other run may send it again.
        outcome: status,
        kind: job.kind,
        order: String(job.order),
        notification: String(job._id),
      });
      continue;
    }

    const context = {
      msg: "",
      kind: job.kind,
      order: String(job.order),
      attempts,
      error: outcome.error,
    };
    if (status === "sent") result.sent++;
    else if (status === "logged") result.logged++;
    else if (status === "skipped") {
      result.skipped++;
      if (outcome.error === "ORDER_CANCELLED") {
        logger.info({ ...context, msg: "Order email skipped: the order was cancelled" });
      } else {
        logger.warn({ ...context, msg: "Order email skipped: no recipient configured" });
      }
    } else if (status === "failed") {
      result.failed++;
      logger.error({ ...context, msg: "Order email failed for good; send it by hand" });
    } else {
      result.retrying++;
      logger.warn({ ...context, msg: "Order email failed; will retry" });
    }
  }
  return result;
};

// ---- Scheduling (started by server.ts, not by tests) ----

let scheduled = false;

const safeRun = async () => {
  try {
    await processDueNotifications();
  } catch (err) {
    logger.error({ msg: "Order email run failed", err: String(err) });
  }
};

// Called after an order commits. Never awaited by checkout, and does nothing until the schedule runs.
export const wakeNotificationWorker = (): void => {
  if (scheduled) setImmediate(() => void safeRun());
};

// A sweep every minute picks up retries and anything a crash left behind. Timers are unref'd, so
// they never keep the process alive.
export const startNotificationSchedule = (): (() => void) => {
  scheduled = true;
  const first = setTimeout(() => void safeRun(), 5_000);
  const interval = setInterval(() => void safeRun(), SWEEP_EVERY_MS);
  first.unref();
  interval.unref();
  return () => {
    scheduled = false;
    clearTimeout(first);
    clearInterval(interval);
  };
};
