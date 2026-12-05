"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Wraps a wide admin table. On narrow screens the table scrolls sideways inside this box: the box
// is a named region that keyboard users can focus and scroll with the arrow keys, and a hint is
// shown only while some columns are actually out of view.
export default function TableScroll({ label, children }: { label: string; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [overflows, setOverflows] = useState(false);

  useEffect(() => {
    const box = ref.current;
    if (!box) return;
    const measure = () => setOverflows(box.scrollWidth > box.clientWidth + 1);
    // No immediate measure(): reading scrollWidth right after mount forces a synchronous layout. The
    // observer reports the first size itself, in the next frame.
    const observer = new ResizeObserver(measure);
    observer.observe(box);
    if (box.firstElementChild) observer.observe(box.firstElementChild);
    return () => observer.disconnect();
  }, []);

  return (
    <>
      {overflows && (
        <p className="border-b border-gray-100 px-5 py-2 text-xs text-gray-600">
          Swipe sideways to see every column.
        </p>
      )}
      {/* The focus ring is drawn inside the box: the admin cards around it clip anything outside. */}
      <div
        ref={ref}
        role="region"
        aria-label={label}
        tabIndex={0}
        className="overflow-x-auto focus-visible:-outline-offset-2"
      >
        {children}
      </div>
    </>
  );
}
