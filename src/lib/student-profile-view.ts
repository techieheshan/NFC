/**
 * Pure helpers for the new Student profile (board "Student-profile"). No database, no clock, nothing server-only: every figure on the profile still
 * comes from `loadStudentProfile` / `studentArrears`; this file only turns what those return into words and tiles, so it can be tested alone.
 */
import type { MonthCell } from "@/lib/student-profile";
import { to12Hour } from "@/lib/colombo-time";

export type DayCode = "MON" | "TUE" | "WED" | "THU" | "FRI" | "SAT" | "SUN";
const DAY_ORDER: DayCode[] = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const DAY_WORD: Record<DayCode, string> = {
  MON: "Monday", TUE: "Tuesday", WED: "Wednesday", THU: "Thursday", FRI: "Friday", SAT: "Saturday", SUN: "Sunday",
};
const DAY_SHORT: Record<DayCode, string> = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };

export type ScheduleRow = { dayOfWeek: DayCode; startTime: string; endTime: string; hall: string | null };

/**
 * "Every Tuesday 2:00–4:00 PM · Hall B". Days that meet at the same time in the same hall share one phrase ("Every Mon, Thu 2:00–4:00 PM"); a
 * course with different times gives one phrase per group, joined with "; ". It reads the course's DEFAULT hall (the recurring timetable, rule 25).
 * A course with no active schedule gives null, so the profile says nothing instead of inventing a time.
 */
export function scheduleText(rows: ScheduleRow[]): string | null {
  if (rows.length === 0) return null;
  const groups = new Map<string, { days: DayCode[]; start: string; end: string; hall: string | null }>();
  for (const r of rows) {
    const k = `${r.startTime}|${r.endTime}|${r.hall ?? ""}`;
    const g = groups.get(k) ?? { days: [], start: r.startTime, end: r.endTime, hall: r.hall };
    if (!g.days.includes(r.dayOfWeek)) g.days.push(r.dayOfWeek);
    groups.set(k, g);
  }
  const ordered = [...groups.values()].map((g) => ({ ...g, days: [...g.days].sort((x, y) => DAY_ORDER.indexOf(x) - DAY_ORDER.indexOf(y)) }));
  const phrases = ordered
    .sort((a, b) => DAY_ORDER.indexOf(a.days[0]) - DAY_ORDER.indexOf(b.days[0]))
    .map((g) => {
      const days = g.days.length === 1 ? DAY_WORD[g.days[0]] : g.days.map((d) => DAY_SHORT[d]).join(", ");
      return `Every ${days} ${to12Hour(g.start)}–${to12Hour(g.end)}${g.hall ? ` · ${g.hall}` : ""}`;
    });
  return phrases.join("; ");
}

/** What one month tile says. Colour is never the only signal: every kind has its own word or mark. */
export type TileKind = "paid" | "half" | "owes" | "free" | "before";
export type Tile = { kind: TileKind; word: string };

/**
 * A month tile. `halfMonth` is true only for a settled month whose payment was recorded as a Half month (it shows ½ and still counts as paid).
 * An earlier "owed" month and the current month are both "owes": the profile does not decide what is owed, the cell already did.
 */
export function tileFor(cell: MonthCell, halfMonth: boolean): Tile {
  if (cell === "paid") return halfMonth ? { kind: "half", word: "½" } : { kind: "paid", word: "Paid" };
  if (cell === "owed") return { kind: "owes", word: "Owes" };
  if (cell === "free") return { kind: "free", word: "Free" };
  return { kind: "before", word: "—" };
}

/** The tile styles (solid Tailwind colours only; one colour set: green paid, orange owes, blue free/info). */
export const TILE_CLASS: Record<TileKind, string> = {
  paid: "bg-emerald-100 text-emerald-900 border border-emerald-600",
  half: "bg-emerald-100 text-emerald-900 border border-emerald-600",
  owes: "bg-orange-100 text-orange-900 border border-orange-500",
  free: "bg-sky-100 text-sky-900 border border-sky-500",
  before: "bg-neutral-50 text-neutral-500 border border-dashed border-neutral-300",
};

/** "Since 2 Jun 2026" from a plain date; null when there is no date. */
export const sinceText = (friendly: string | null) => (friendly ? `Since ${friendly}` : null);

/** First `n` rows and whether more exist (the rest sit behind a "Show all" that needs no script). */
export function firstAndRest<T>(rows: T[], n: number): { head: T[]; rest: T[] } {
  return { head: rows.slice(0, n), rest: rows.slice(n) };
}

/** "ICT · Sep 2026" / "Admission" / "Smart card" — what the payment was for, in words. */
export function paymentWhat(p: { kind: "ADMISSION" | "SMART_CARD" | "CLASS"; course: string | null; billing: string | null }): string {
  if (p.kind === "ADMISSION") return "Admission";
  if (p.kind === "SMART_CARD") return "Smart card";
  return [p.course ?? "Class", p.billing].filter(Boolean).join(" · ");
}

/** The second line of a payment: "17 Nov 2026 · Half · by Sadun" — the pieces that exist, in order. */
export function paymentMeta(p: { date: string; tier: string | null; mode: "HALF" | "NO_CHARGE" | undefined; by: string | null; cancelled: boolean; cancelReason: string | null }): string {
  const parts: string[] = [p.date];
  if (p.mode === "HALF") parts.push("Half month");
  else if (p.mode === "NO_CHARGE") parts.push("No charge");
  else if (p.tier) parts.push(p.tier);
  if (p.by) parts.push(`by ${p.by}`);
  if (p.cancelled) parts.push(p.cancelReason ? `cancelled: ${p.cancelReason}` : "cancelled");
  return parts.join(" · ");
}

/**
 * "2500.00" → "2,500.00". String work only on a figure that was already computed and formatted (two decimals) by the existing functions; it never
 * parses to a number, so it cannot change a cent. Anything that is not digits with an optional .dd comes back unchanged.
 */
export function groupThousands(amount: string): string {
  const m = /^(-?)(\d+)(\.\d+)?$/.exec(amount);
  if (!m) return amount;
  return `${m[1]}${m[2].replace(/\B(?=(\d{3})+(?!\d))/g, ",")}${m[3] ?? ""}`;
}
