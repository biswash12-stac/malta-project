// Date ranges for Sales & Analytics. Days are Malta calendar days ("YYYY-MM-DD"), both ends
// inclusive, matching GET /admin/analytics (backend/API.md → Admin analytics).

export type AnalyticsPreset = "this-month" | "last-month" | "last-3-months" | "this-year";
export type DayRange = { from: string; to: string };

export const PRESET_LABELS: Record<AnalyticsPreset, string> = {
  "this-month": "This month",
  "last-month": "Last month",
  "last-3-months": "Last 3 months",
  "this-year": "This year",
};

export const MAX_RANGE_DAYS = 731; // the backend's limit: two years

// en-CA prints YYYY-MM-DD.
const maltaDay = new Intl.DateTimeFormat("en-CA", {
  timeZone: "Europe/Malta",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export const maltaToday = (now = new Date()) => maltaDay.format(now);

const pad = (n: number) => String(n).padStart(2, "0");
const firstOfMonth = (year: number, month: number) => {
  // month may run below 1; normalise it to an earlier year.
  const y = year + Math.floor((month - 1) / 12);
  const m = ((((month - 1) % 12) + 12) % 12) + 1;
  return `${y}-${pad(m)}-01`;
};
const lastOfMonth = (year: number, month: number) => {
  const [y, m] = firstOfMonth(year, month).split("-").map(Number);
  return `${y}-${pad(m)}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`;
};

// "Last 3 months" is this month and the two before it, up to today.
export const presetRange = (preset: AnalyticsPreset, today: string): DayRange => {
  const [year, month] = today.split("-").map(Number);
  switch (preset) {
    case "this-month":
      return { from: firstOfMonth(year, month), to: today };
    case "last-month":
      return { from: firstOfMonth(year, month - 1), to: lastOfMonth(year, month - 1) };
    case "last-3-months":
      return { from: firstOfMonth(year, month - 2), to: today };
    case "this-year":
      return { from: `${year}-01-01`, to: today };
  }
};

const isDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(`${value}T00:00:00Z`));

// Why a custom range can't be used, or null when it can.
export const customRangeProblem = (from: string, to: string): string | null => {
  if (!isDay(from) || !isDay(to)) return "Choose both a start and an end date.";
  if (from > to) return "The start date must be on or before the end date.";
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000 + 1;
  if (days > MAX_RANGE_DAYS) return "Choose a range of at most two years.";
  return null;
};
