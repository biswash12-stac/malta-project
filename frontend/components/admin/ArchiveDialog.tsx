"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { Archive, X } from "lucide-react";

type ArchiveDialogProps = {
  title: string;
  children: ReactNode; // what archiving does, in a sentence or two
  confirmLabel: string;
  busy: boolean;
  error: string; // the server's reason when it refused; the dialog stays open to show it
  onConfirm: () => void;
  onCancel: () => void;
};

// Confirmation before archiving an order or a product. Escape and the close button cancel; focus
// starts on Cancel, so pressing Enter by mistake never archives anything. It can open on top of
// another dialog (the order details): its Escape is handled first and goes no further.
export default function ArchiveDialog({ title, children, confirmLabel, busy, error, onConfirm, onCancel }: ArchiveDialogProps) {
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      onCancel();
    };
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      opener?.focus();
    };
  }, [onCancel]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4">
      <div role="alertdialog" aria-modal="true" aria-labelledby={titleId} className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
            <Archive className="text-amber-800" size={22} aria-hidden="true" />
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Close"
            className="rounded-lg p-2 text-gray-600 transition hover:bg-gray-100 hover:text-gray-800"
          >
            <X size={20} aria-hidden="true" />
          </button>
        </div>

        <h2 id={titleId} className="mt-5 text-xl font-bold text-gray-900">
          {title}
        </h2>
        <div className="mt-2 space-y-2 text-sm leading-6 text-gray-600">{children}</div>

        {error && (
          <p role="alert" className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="mt-7 flex justify-end gap-3">
          <button
            ref={cancelRef}
            type="button"
            onClick={onCancel}
            className="rounded-lg border border-gray-200 px-5 py-3 text-sm font-medium text-gray-700 transition hover:bg-gray-100"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="inline-flex items-center gap-2 rounded-lg bg-gray-900 px-5 py-3 text-sm font-semibold text-white transition hover:bg-black disabled:cursor-wait disabled:opacity-60"
          >
            <Archive size={16} aria-hidden="true" />
            {busy ? "Archiving..." : confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
