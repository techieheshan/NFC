import { clashesFor, type AllocatedClass } from "@/lib/halls";

/**
 * Small pure helpers behind the Hall Allocation screen (server side only: they use the hall resolver's own clash rule, never a second one).
 */

/** The calendar day `n` days from a "YYYY-MM-DD" (pure date arithmetic in UTC: no clock, no time zone can move it). */
export function addDays(date: string, n: number): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return date;
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** "Sunday 13 Dec" for a day; anything that is not a real day comes back unchanged. */
export function dayLabel(date: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  if (!m) return date;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  if (Number.isNaN(d.getTime())) return date;
  return new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "short", timeZone: "UTC" }).format(d);
}

/**
 * For each class and each hall: who is ALREADY in that hall at that time on this day ("Physics (10:00–12:00)"), so the hall sheet can warn
 * BEFORE the move. It is a warning only (rule 25: two classes really do share a room): choosing the hall still saves.
 */
export function clashNotes(classes: AllocatedClass[], hallIds: number[]): Record<string, Record<number, string>> {
  const out: Record<string, Record<number, string>> = {};
  for (const c of classes) {
    for (const id of hallIds) {
      const others = clashesFor(c, id, classes);
      if (others.length > 0) (out[c.key] ??= {})[id] = others.map((o) => `${o.course} (${o.startTime}–${o.endTime})`).join(", ");
    }
  }
  return out;
}
