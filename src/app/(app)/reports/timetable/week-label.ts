import { MONTH_SHORT } from "@/lib/calendar-grid";

/** "13 – 19 Dec 2026", or "29 Nov – 5 Dec 2026" across a month end. */
export function weekLabel(from: string, to: string): string {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  if (y1 !== y2) return `${d1} ${MONTH_SHORT[m1 - 1]} ${y1} – ${d2} ${MONTH_SHORT[m2 - 1]} ${y2}`;
  if (m1 !== m2) return `${d1} ${MONTH_SHORT[m1 - 1]} – ${d2} ${MONTH_SHORT[m2 - 1]} ${y2}`;
  return `${d1} – ${d2} ${MONTH_SHORT[m2 - 1]} ${y2}`;
}
