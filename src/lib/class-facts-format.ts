import { colomboNow, to12Hour } from "@/lib/colombo-time";

/**
 * Words for the counter result panel's "last payment" and "last attended" lines. Pure; the clock is only ever the
 * Colombo one (rule 15), whatever the server's zone, and no zone name is ever printed.
 */

const WEEKDAY_SHORT: Record<string, string> = { MON: "Mon", TUE: "Tue", WED: "Wed", THU: "Thu", FRI: "Fri", SAT: "Sat", SUN: "Sun" };
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-09" -> "Wed 9 Dec". Midday UTC is safely inside the Colombo day. */
export function dayLabel(isoDate: string): string {
  const [, m, d] = isoDate.split("-").map(Number);
  const wd = WEEKDAY_SHORT[colomboNow(new Date(`${isoDate}T06:00:00.000Z`)).dayOfWeek] ?? "";
  return `${wd} ${d} ${MONTH_SHORT[m - 1]}`;
}

/** An instant -> the Colombo day and time it was: { day: "Wed 9 Dec", time: "4:12 PM" }. */
export function paidWhen(at: Date): { day: string; time: string } {
  const c = colomboNow(at);
  return { day: dayLabel(c.date), time: to12Hour(c.time) };
}

/** A billing month: "Nov 2026". */
export const billingMonthLabel = (year: number, month: number) => `${MONTH_SHORT[month - 1]} ${year}`;

/** The upper-case month word on the status band: "DEC". */
export const bandMonth = (month: number) => MONTH_SHORT[month - 1].toUpperCase();
