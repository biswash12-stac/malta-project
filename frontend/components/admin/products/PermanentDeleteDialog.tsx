"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Trash2, X } from "lucide-react";

// Confirmation for deleting a product (active or archived) or a category permanently. The admin types the exact name; the
// server checks it again and refuses a product any order or stock record refers to, or a category that
// still has products (its reason shows here). Focus starts in the name field; Escape cancels.
export default function PermanentDeleteDialog({
  kind = "product",
  productName,
  busy,
  error,
  onConfirm,
  onCancel,
}: {
  kind?: "product" | "category";
  productName: string;
  busy: boolean;
  error: string;
  onConfirm: (typedName: string) => void;
  onCancel: () => void;
}) {
  const titleId = useId();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const matches = typed === productName;

  useEffect(() => {
    const opener = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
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
      {/* The role is on a div: a <form> may not carry role="alertdialog" (axe aria-allowed-role). */}
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl"
      >
        <form
          onSubmit={(event) => {
            event.preventDefault();
            if (matches && !busy) onConfirm(typed);
          }}
        >
          <div className="flex items-start justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50">
              <Trash2 className="text-red-700" size={22} aria-hidden="true" />
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Close"
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
            >
              <X size={20} aria-hidden="true" />
            </button>
          </div>
          <h2 id={titleId} className="mt-5 text-xl font-bold text-gray-900">
            Delete permanently?
          </h2>
          <div className="mt-2 space-y-2 text-sm leading-6 text-gray-600">
            <p>
              <strong className="text-gray-900">{productName}</strong> and its
              record will be removed for good. This can&apos;t be undone.
            </p>
            {kind === "product" ? (
              <p>
                Only for products that never sold. A product in any order or
                with stock history can&apos;t be deleted: archive it instead, so
                past orders and reports keep it.
              </p>
            ) : (
              <p>
                Only for empty categories. A category that still has products
                (active, hidden or archived) can&apos;t be deleted: move or
                delete those products first, or hide the category instead. Its
                products are never changed.
              </p>
            )}
          </div>
          <label
            htmlFor={inputId}
            className="mt-4 block text-sm font-medium text-gray-800"
          >
            Type the {kind} name to confirm
          </label>
          <input
            ref={inputRef}
            id={inputId}
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            autoComplete="off"
            spellCheck={false}
            className="mt-1 w-full rounded-lg border border-gray-500 px-3 py-2.5 text-sm outline-none focus:border-red-700"
          />
          {error && (
            <p
              role="alert"
              className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {error}
            </p>
          )}
          <div className="mt-6 flex justify-end gap-3">
            <button
              type="button"
              onClick={onCancel}
              className="rounded-lg border border-gray-200 px-5 py-3 text-sm font-medium text-gray-700 hover:bg-gray-100"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!matches || busy}
              className="inline-flex items-center gap-2 rounded-lg bg-red-700 px-5 py-3 text-sm font-semibold text-white hover:bg-red-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 size={16} aria-hidden="true" />
              {busy ? "Deleting..." : "Delete permanently"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
