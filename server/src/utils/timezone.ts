/**
 * Pure IANA timezone helpers using Intl.DateTimeFormat.
 * No external dependencies. Unit-testable without DB or clock.
 */

/**
 * Convert a local-time minute-of-day (0–1439) on a specific date string (YYYY-MM-DD)
 * in a given IANA timezone to a UTC Date.
 *
 * Throws if the timezone string is invalid.
 */
export function localMinuteToUtc(date: string, minute: number, tz: string): Date {
  // Validate the tz early; Intl throws RangeError for invalid IANA names.
  new Intl.DateTimeFormat("en", { timeZone: tz });

  const [year, month, day] = date.split("-").map(Number);
  const hours = Math.floor(minute / 60);
  const mins = minute % 60;

  // Build a wall-clock time string and ask Temporal-polyfill-free Intl to resolve it.
  // We iterate forward from a UTC anchor until the local time matches.
  // Simpler: use the difference between a known UTC instant and its local representation.
  const utcGuess = new Date(Date.UTC(year, month - 1, day, hours, mins, 0));

  // Find the UTC offset for this tz at approximately this time using Intl.
  const offset = getUtcOffsetMinutes(utcGuess, tz);

  return new Date(utcGuess.getTime() - offset * 60_000);
}

/**
 * Returns UTC offset in minutes for a given UTC instant in the given IANA tz.
 * Positive = UTC+N (e.g., Cairo UTC+2 → 120).
 */
function getUtcOffsetMinutes(utcDate: Date, tz: string): number {
  // Get the local time parts for this UTC instant in the target tz.
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(utcDate);
  const get = (type: string) => parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);

  const localYear = get("year");
  const localMonth = get("month") - 1;
  const localDay = get("day");
  let localHour = get("hour");
  const localMinute = get("minute");
  const localSecond = get("second");
  if (localHour === 24) localHour = 0; // midnight edge case

  const localAsUtc = Date.UTC(localYear, localMonth, localDay, localHour, localMinute, localSecond);
  return Math.round((localAsUtc - utcDate.getTime()) / 60_000);
}

/**
 * Format a UTC Date in a given IANA timezone and locale.
 * Returns a human-readable string like "Mon, 14 Jul 2026, 09:00".
 */
export function formatInTz(utc: Date, tz: string, locale: string): string {
  try {
    return new Intl.DateTimeFormat(locale, {
      timeZone: tz,
      weekday: "short",
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).format(utc);
  } catch {
    // Invalid tz or locale — fall back to UTC representation.
    return utc.toISOString();
  }
}
