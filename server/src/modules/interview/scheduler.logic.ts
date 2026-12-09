/**
 * Pure scheduling logic. No DB, no I/O. Unit-testable without infra.
 */

export interface AvailabilityWindow {
  id: string;
  weekday: number | null;    // 0=Mon…6=Sun; null for specific_date windows
  specificDate: string | null; // YYYY-MM-DD; null for recurring windows
  startMinute: number;
  endMinute: number;
  slotMinutes: number;
  timezone: string;
  format: string;
}

export interface OpenSlot {
  startUtc: Date;
  endUtc: Date;
  format: string;
  availabilityId: string;
}

/**
 * True if [aStart, aEnd) overlaps [bStart, bEnd).
 * Half-open intervals: touching edges (aEnd === bStart) do NOT overlap.
 */
export function intervalsOverlap(aStart: Date, aEnd: Date, bStart: Date, bEnd: Date): boolean {
  return aStart < bEnd && aEnd > bStart;
}

/**
 * Given availability windows and already-booked slots, enumerate all bookable
 * start times within [fromUtc, toUtc] that are in the future (> nowUtc) and
 * do not overlap any booked slot.
 */
export function generateOpenSlots(
  windows: AvailabilityWindow[],
  bookedSlots: { scheduledAt: Date; durationMinutes: number }[],
  opts: { fromUtc: Date; toUtc: Date; nowUtc: Date }
): OpenSlot[] {
  const { fromUtc, toUtc, nowUtc } = opts;
  const results: OpenSlot[] = [];

  // Iterate day by day from fromUtc to toUtc.
  const cursor = new Date(fromUtc);
  cursor.setUTCHours(0, 0, 0, 0);
  const end = new Date(toUtc);
  end.setUTCHours(23, 59, 59, 999);

  while (cursor <= end) {
    // Day-of-week in UTC (0=Sun…6=Sat → convert to 0=Mon…6=Sun)
    const dowUtcSun = cursor.getUTCDay(); // 0=Sun
    const dowMon = dowUtcSun === 0 ? 6 : dowUtcSun - 1; // 0=Mon…6=Sun
    const isoDate = cursor.toISOString().slice(0, 10);

    for (const win of windows) {
      // Match recurring by weekday OR one-off by specificDate.
      const matches =
        (win.weekday !== null && win.weekday === dowMon) ||
        (win.specificDate !== null && win.specificDate === isoDate);
      if (!matches) continue;

      // Enumerate slots within the window.
      let minute = win.startMinute;
      while (minute + win.slotMinutes <= win.endMinute) {
        const slotStart = minuteOnDayToUtc(isoDate, minute, win.timezone);
        const slotEnd = new Date(slotStart.getTime() + win.slotMinutes * 60_000);

        // Skip past slots and slots outside the query range.
        if (slotStart <= nowUtc) { minute += win.slotMinutes; continue; }
        if (slotStart < fromUtc || slotEnd > new Date(toUtc.getTime() + win.slotMinutes * 60_000)) {
          minute += win.slotMinutes;
          continue;
        }

        // Check for overlaps with already-booked slots.
        const overlaps = bookedSlots.some((b) => {
          const bEnd = new Date(b.scheduledAt.getTime() + b.durationMinutes * 60_000);
          return intervalsOverlap(slotStart, slotEnd, b.scheduledAt, bEnd);
        });

        if (!overlaps) {
          results.push({
            startUtc: slotStart,
            endUtc: slotEnd,
            format: win.format,
            availabilityId: win.id,
          });
        }

        minute += win.slotMinutes;
      }
    }

    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }

  // Sort chronologically.
  results.sort((a, b) => a.startUtc.getTime() - b.startUtc.getTime());
  return results;
}

/**
 * Which reminder (if any) is due for a slot right now.
 * 24h window: 0 < (scheduled - now) <= 24h AND sent24h is null.
 * 1h window:  0 < (scheduled - now) <= 1h  AND sent1h is null.
 * The 1h window takes precedence when both could apply and 24h was already sent.
 */
export function reminderDue(
  scheduledAtUtc: Date,
  nowUtc: Date,
  sent: { sent24h: Date | null; sent1h: Date | null }
): "24h" | "1h" | null {
  const diffMs = scheduledAtUtc.getTime() - nowUtc.getTime();
  if (diffMs <= 0) return null; // Past or exactly now — no reminder.

  const h24Ms = 24 * 60 * 60 * 1000;
  const h1Ms  =      60 * 60 * 1000;

  // 1h window takes precedence.
  if (diffMs <= h1Ms && !sent.sent1h) return "1h";
  // 24h window (but only if NOT in the 1h window, i.e., more than 1h away — handled above).
  if (diffMs <= h24Ms && !sent.sent24h) return "24h";

  return null;
}

// ---------------------------------------------------------------------------
// Internal helper: convert a local minute-of-day on a YYYY-MM-DD date in a
// given IANA tz to a UTC Date. Mirrors timezone.ts but kept inline so this
// module has zero imports and remains pure for testing.
// ---------------------------------------------------------------------------
function minuteOnDayToUtc(date: string, minute: number, tz: string): Date {
  try {
    const [year, month, day] = date.split("-").map(Number);
    const hours = Math.floor(minute / 60);
    const mins = minute % 60;
    const utcGuess = new Date(Date.UTC(year, month - 1, day, hours, mins, 0));
    const offset = getOffsetMinutes(utcGuess, tz);
    return new Date(utcGuess.getTime() - offset * 60_000);
  } catch {
    // Fallback: treat timezone as UTC.
    const [year, month, day] = date.split("-").map(Number);
    return new Date(Date.UTC(year, month - 1, day, Math.floor(minute / 60), minute % 60, 0));
  }
}

function getOffsetMinutes(utcDate: Date, tz: string): number {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: tz,
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", second: "2-digit",
    hour12: false,
  });
  const parts = fmt.formatToParts(utcDate);
  const get = (type: string) => parseInt(parts.find((p) => p.type === type)?.value ?? "0", 10);
  let h = get("hour"); if (h === 24) h = 0;
  const localUtc = Date.UTC(get("year"), get("month") - 1, get("day"), h, get("minute"), get("second"));
  return Math.round((localUtc - utcDate.getTime()) / 60_000);
}
