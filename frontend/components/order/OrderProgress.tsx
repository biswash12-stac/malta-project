import { Check, X } from "lucide-react";

import { formatDateTime, STATUS_LABELS } from "@/lib/order-display";
import { progressSteps } from "@/lib/order-edit";
import type { OrderStatus } from "@/types/order";

const STATE_TEXT = {
  done: "completed",
  current: "current step",
  upcoming: "not reached yet",
  cancelled: "order cancelled",
} as const;

// The backend's status path as one line of steps: across from tablet width, down on phones.
// Only statuses the backend has; each time comes from the order's history, nothing is estimated.
// Done steps are ink, the current step is the one green mark, upcoming steps are hollow.
export default function OrderProgress({
  status,
  history,
}: {
  status: OrderStatus;
  history: { status: OrderStatus; at: string }[];
}) {
  const steps = progressSteps(status, history);

  return (
    <ol aria-label="Order progress" className="grid gap-0 sm:auto-cols-fr sm:grid-flow-col">
      {steps.map((step, index) => {
        const last = index === steps.length - 1;
        return (
          <li
            key={step.status}
            aria-current={step.state === "current" ? "step" : undefined}
            className="relative flex gap-3 pb-5 last:pb-0 sm:flex-col sm:gap-2 sm:pb-0 sm:pr-3"
          >
            {/* Connector to the next step: down on phones, across from tablet width. */}
            {!last && (
              <span
                aria-hidden="true"
                className={`absolute left-[9px] top-6 bottom-0 w-0.5 sm:left-6 sm:right-0 sm:top-[9px] sm:bottom-auto sm:h-0.5 sm:w-auto ${
                  step.state === "done" ? "bg-ink" : "bg-line"
                }`}
              />
            )}
            <span
              aria-hidden="true"
              className={`relative flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${
                step.state === "cancelled"
                  ? "bg-red-700 text-white"
                  : step.state === "done"
                    ? "bg-ink text-white"
                    : step.state === "current"
                      ? "bg-green-700 ring-4 ring-green-700/15"
                      : "border-2 border-line bg-white"
              }`}
            >
              {step.state === "done" && <Check size={12} strokeWidth={3} />}
              {step.state === "cancelled" && <X size={12} strokeWidth={3} />}
              {step.state === "current" && <span className="h-1.5 w-1.5 rounded-full bg-white" />}
            </span>
            <span className="min-w-0 -mt-0.5 sm:mt-0">
              <span
                className={`block text-sm leading-5 ${
                  step.state === "cancelled"
                    ? "font-semibold text-red-800"
                    : step.state === "current"
                      ? "font-semibold text-ink"
                      : step.state === "done"
                        ? "text-ink"
                        : "text-gray-600"
                }`}
              >
                {STATUS_LABELS[step.status]}
              </span>
              <span className="sr-only">, {STATE_TEXT[step.state]}</span>
              {step.at && <span className="block text-xs leading-5 text-gray-600">{formatDateTime(step.at)}</span>}
            </span>
          </li>
        );
      })}
    </ol>
  );
}
