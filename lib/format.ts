// Money formatter — VND only.
// Display style: "1,000,000 ₫" (en-US thousand separators + dong symbol).
// We use en-US for the digit grouping (commas) since that's what users
// requested in the UI; the ₫ suffix is appended manually.

const GROUPER = new Intl.NumberFormat("en-US", {
  maximumFractionDigits: 0,
});

export function formatMoney(amount: number): string {
  return `${GROUPER.format(Math.round(amount))} ₫`;
}

/** Format an integer with comma thousand-separators (no symbol). */
export function formatNumber(amount: number): string {
  return GROUPER.format(Math.round(amount));
}

/** Strip non-digit characters from a user-typed amount and return a number. */
export function parseAmount(raw: string): number {
  const digits = raw.replace(/[^\d]/g, "");
  return digits === "" ? NaN : Number(digits);
}

// ----------------------------------------------------------------------------
// Date helpers (for the timeline view)
// ----------------------------------------------------------------------------

const DATE_FORMATTER = new Intl.DateTimeFormat("en-GB", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** "2026-06-01" -> "Today" / "Yesterday" / "Monday, 1 June 2026" */
export function formatDateHeading(isoDate: string): string {
  // Compare in UTC-by-day to avoid timezone drift between server / client.
  const todayIso = new Date().toISOString().slice(0, 10);
  if (isoDate === todayIso) return "Today";

  const yest = new Date();
  yest.setUTCDate(yest.getUTCDate() - 1);
  if (isoDate === yest.toISOString().slice(0, 10)) return "Yesterday";

  // Parse as a local date (no time) to keep the formatter from shifting.
  const [y, m, d] = isoDate.split("-").map(Number);
  return DATE_FORMATTER.format(new Date(y, m - 1, d));
}
