/**
 * Display formatting. Dates are shown in UTC with the zone written out, so the server-rendered
 * HTML is the same whatever the server's or viewer's time zone.
 */
const dateTime = new Intl.DateTimeFormat("en-US", {
  dateStyle: "medium",
  timeStyle: "short",
  timeZone: "UTC",
  hourCycle: "h23",
});
const integer = new Intl.NumberFormat("en-US", { maximumFractionDigits: 0 });

export function formatDateTime(date: Date): string {
  return `${dateTime.format(date)} UTC`;
}

export function formatNumber(value: number): string {
  return integer.format(value);
}

/** Up to two initials for an avatar: "Alice Customer" → "AC", "admin" → "A". */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0]!.toUpperCase())
    .join("");
}

/** The first 8 characters of an id, for compact display. */
export function shortId(id: string): string {
  return id.slice(0, 8);
}
