"use client";

// Charts for Sales & Analytics, built from plain SVG and HTML (no chart library is installed, and
// these forms don't need one). Colours were checked with the dataviz palette validator: brand green
// #00753E for the current period and turmeric #C0780A for the previous one pass every check against a
// white surface (CVD separation 8.7). The previous period is also dashed, so colour never carries it alone.
// Every value reachable through a tooltip is also in the table view.
import { useEffect, useRef, useState, type KeyboardEvent } from "react";

export const CURRENT = "#00753E";
export const PREVIOUS = "#C0780A";

// Round tick values: 0, then 4 steps of 1, 2 or 5 × a power of ten.
const niceMax = (max: number) => {
  if (max <= 0) return 4;
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw) ?? raw;
  return step * 4;
};

const useWidth = () => {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.floor(entry.contentRect.width)));
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return { ref, width };
};

type TrendPoint = { label: string; value: number; previous: number };

// Daily revenue against the same days of the previous period.
export function TrendChart({
  points,
  format,
  formatTick,
  label,
  currentName,
  previousName,
}: {
  points: TrendPoint[];
  format: (value: number) => string;
  formatTick: (value: number) => string;
  label: string;
  currentName: string;
  previousName: string;
}) {
  const { ref, width } = useWidth();
  const [active, setActive] = useState<number | null>(null);
  const height = 240;
  const pad = { top: 12, right: 12, bottom: 28, left: 56 };
  const plotW = Math.max(0, width - pad.left - pad.right);
  const plotH = height - pad.top - pad.bottom;
  const max = niceMax(Math.max(0, ...points.flatMap((p) => [p.value, p.previous])));
  const x = (i: number) => pad.left + (points.length <= 1 ? plotW / 2 : (i / (points.length - 1)) * plotW);
  const y = (v: number) => pad.top + plotH - (v / max) * plotH;
  const path = (key: "value" | "previous") => points.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[key]).toFixed(1)}`).join("");
  const ticks = [0, 1, 2, 3, 4].map((k) => (max / 4) * k);
  const labelIdx = points.length <= 1 ? [0] : [0, Math.floor((points.length - 1) / 2), points.length - 1];

  const pick = (clientX: number, rect: DOMRect) => {
    if (!points.length || plotW <= 0) return;
    const ratio = (clientX - rect.left - pad.left) / plotW;
    setActive(Math.min(points.length - 1, Math.max(0, Math.round(ratio * (points.length - 1)))));
  };
  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    if (!points.length) return;
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (event.key === "Home") setActive(0);
    else if (event.key === "End") setActive(points.length - 1);
    else if (step) setActive((current) => Math.min(points.length - 1, Math.max(0, (current ?? (step > 0 ? -1 : points.length)) + step)));
    else return;
    event.preventDefault();
  };
  const point = active === null ? null : points[active];

  return (
    <div>
      <div className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-xs text-gray-700" aria-hidden="true">
        <span className="flex items-center gap-2">
          <svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke={CURRENT} strokeWidth="2" /></svg>
          {currentName}
        </span>
        <span className="flex items-center gap-2">
          <svg width="18" height="4"><line x1="0" y1="2" x2="18" y2="2" stroke={PREVIOUS} strokeWidth="2" strokeDasharray="4 3" /></svg>
          {previousName}
        </span>
      </div>
      <div ref={ref} className="relative">
        {width > 0 && (
          <svg
            width={width}
            height={height}
            role="img"
            aria-label={`${label}. Use the left and right arrow keys to read each day.`}
            tabIndex={0}
            onKeyDown={onKey}
            onBlur={() => setActive(null)}
            onPointerMove={(event) => pick(event.clientX, event.currentTarget.getBoundingClientRect())}
            onPointerLeave={() => setActive(null)}
            className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-green-700"
          >
            {ticks.map((t) => (
              <g key={t}>
                <line x1={pad.left} x2={width - pad.right} y1={y(t)} y2={y(t)} stroke="#e6dcc8" strokeWidth="1" />
                <text x={pad.left - 8} y={y(t)} dy="0.32em" textAnchor="end" fontSize="11" fill="#5b4f3f">
                  {formatTick(t)}
                </text>
              </g>
            ))}
            {labelIdx.map((i) => (
              <text key={i} x={x(i)} y={height - 8} textAnchor={i === 0 ? "start" : i === points.length - 1 ? "end" : "middle"} fontSize="11" fill="#5b4f3f">
                {points[i]?.label}
              </text>
            ))}
            <path d={path("previous")} fill="none" stroke={PREVIOUS} strokeWidth="2" strokeDasharray="4 3" strokeLinejoin="round" />
            <path d={path("value")} fill="none" stroke={CURRENT} strokeWidth="2" strokeLinejoin="round" />
            {point && active !== null && (
              <g>
                <line x1={x(active)} x2={x(active)} y1={pad.top} y2={pad.top + plotH} stroke="#a3937a" strokeWidth="1" />
                <circle cx={x(active)} cy={y(point.previous)} r="4" fill={PREVIOUS} stroke="#fff" strokeWidth="2" />
                <circle cx={x(active)} cy={y(point.value)} r="4" fill={CURRENT} stroke="#fff" strokeWidth="2" />
              </g>
            )}
          </svg>
        )}
        {point && active !== null && (
          <div
            role="status"
            className="pointer-events-none absolute top-2 z-10 min-w-40 rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg"
            style={x(active) > width / 2 ? { right: width - x(active) + 12 } : { left: x(active) + 12 }}
          >
            <p className="font-semibold text-gray-900">{point.label}</p>
            <p className="mt-1 flex items-center gap-2">
              <svg width="12" height="4" aria-hidden="true"><line x1="0" y1="2" x2="12" y2="2" stroke={CURRENT} strokeWidth="2" /></svg>
              <strong className="text-gray-900">{format(point.value)}</strong>
              <span className="text-gray-600">{currentName}</span>
            </p>
            <p className="mt-0.5 flex items-center gap-2">
              <svg width="12" height="4" aria-hidden="true"><line x1="0" y1="2" x2="12" y2="2" stroke={PREVIOUS} strokeWidth="2" strokeDasharray="4 3" /></svg>
              <strong className="text-gray-900">{format(point.previous)}</strong>
              <span className="text-gray-600">{previousName}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

// Monthly revenue: one column per month, value on hover and focus, all values in the table view.
export function MonthColumns({
  months,
  format,
}: {
  months: { label: string; value: number; detail: string }[];
  format: (value: number) => string;
}) {
  const max = niceMax(Math.max(0, ...months.map((m) => m.value)));
  const [active, setActive] = useState<number | null>(null);
  return (
    <div className="flex h-48 items-end gap-2 border-b border-gray-300 pb-0">
      {months.map((m, i) => (
        <div key={m.label} className="relative flex h-full min-w-0 flex-1 flex-col items-center justify-end">
          {active === i && (
            <div role="status" className="absolute bottom-full z-10 mb-1 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 py-2 text-xs shadow-lg">
              <strong className="text-gray-900">{format(m.value)}</strong> <span className="text-gray-600">{m.label} · {m.detail}</span>
            </div>
          )}
          <button
            type="button"
            aria-label={`${m.label}: ${format(m.value)}, ${m.detail}`}
            onPointerEnter={() => setActive(i)}
            onPointerLeave={() => setActive(null)}
            onFocus={() => setActive(i)}
            onBlur={() => setActive(null)}
            className="flex h-full w-full items-end justify-center rounded-t outline-none focus-visible:ring-2 focus-visible:ring-green-700"
          >
            <span
              className="block w-full max-w-6 rounded-t-[4px] transition-opacity"
              style={{ height: `${(m.value / max) * 100}%`, minHeight: m.value > 0 ? 2 : 0, background: CURRENT, opacity: active === null || active === i ? 1 : 0.6 }}
            />
          </button>
        </div>
      ))}
    </div>
  );
}

// Top sellers: a ranked list of horizontal bars, each labelled with its value.
export function RankedBars({ rows }: { rows: { label: string; value: number; display: string }[] }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ol className="space-y-2.5">
      {rows.map((r, i) => (
        <li key={`${r.label}-${i}`} className="grid grid-cols-[minmax(0,10rem)_minmax(0,1fr)_auto] items-center gap-3 text-sm sm:grid-cols-[minmax(0,14rem)_minmax(0,1fr)_auto]">
          <span className="truncate text-gray-800" title={r.label}>
            {i + 1}. {r.label}
          </span>
          <span className="h-4" aria-hidden="true">
            <span className="block h-full rounded-r-[4px]" style={{ width: `${(r.value / max) * 100}%`, minWidth: 2, background: CURRENT }} />
          </span>
          <span className="tabular-nums font-semibold text-gray-900">{r.display}</span>
        </li>
      ))}
    </ol>
  );
}
