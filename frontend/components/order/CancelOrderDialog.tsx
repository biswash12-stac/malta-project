"use client";

import { useEffect, useRef } from "react";

// Confirmation before cancelling. A native <dialog> opened with showModal(): the browser keeps focus
// inside it, closes it with Escape and returns focus to the button that opened it. The safe choice,
// keeping the order, has the focus.
export default function CancelOrderDialog({
  open,
  orderNumber,
  busy,
  onConfirm,
  onClose,
}: {
  open: boolean;
  orderNumber: string;
  busy: boolean;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby="cancel-order-title"
      aria-describedby="cancel-order-text"
      onClose={onClose}
      onCancel={(event) => {
        if (busy) event.preventDefault(); // no closing halfway through the request
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-xl bg-white p-0 text-ink shadow-xl backdrop:bg-ink/60"
    >
      <div className="p-6">
        <h2 id="cancel-order-title" className="text-lg font-semibold">
          Cancel order {orderNumber}?
        </h2>
        <p id="cancel-order-text" className="mt-2 text-sm leading-6 text-gray-700">
          The items go back on sale and nothing will be delivered. This can&apos;t be undone.
        </p>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            autoFocus
            disabled={busy}
            onClick={onClose}
            className="h-10 rounded-lg border border-gray-400 px-4 text-sm font-semibold transition-colors hover:bg-gray-50 active:bg-gray-100 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
          >
            Keep order
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={onConfirm}
            className="h-10 whitespace-nowrap rounded-lg bg-red-700 px-4 text-sm font-semibold text-white transition-colors hover:bg-red-800 active:bg-red-900 disabled:cursor-not-allowed disabled:opacity-50 motion-reduce:transition-none"
          >
            {busy ? "Cancelling…" : "Cancel order"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
