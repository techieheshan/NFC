import type { MonthCounts } from "@/lib/month-status";

/**
 * The class headcount, big enough to read at a glance: in class, attended, did not attend, paid, not paid.
 *
 * Nothing is computed here beyond one addition for display: "Not paid" is the report's own `notPaid` plus `overdue` (both are
 * students who still owe; a FREE student is in the class and counts in neither). The numbers come from the same row the
 * Daily Attendance cards and the class list already use, so they cannot disagree. Words under every figure, never colour alone;
 * a zero is greyed, like the four payment boxes below. No JavaScript, no `:has()`, nothing newer than Chrome 102.
 */
export function HeadCounts({
  inClass,
  attended,
  didNotAttend,
  states,
}: {
  inClass: number;
  attended: number;
  didNotAttend: number;
  states: MonthCounts;
}) {
  const cells: { label: string; n: number; tone: string }[] = [
    { label: "In class", n: inClass, tone: "border-violet-300 bg-violet-50 text-violet-900" },
    { label: "Attended", n: attended, tone: "border-emerald-300 bg-emerald-50 text-emerald-900" },
    { label: "Did not attend", n: didNotAttend, tone: "border-slate-300 bg-slate-100 text-slate-900" },
    { label: "Paid", n: states.paid, tone: "border-emerald-300 bg-emerald-50 text-emerald-900" },
    { label: "Not paid", n: states.notPaid + states.overdue, tone: "border-orange-300 bg-orange-50 text-orange-900" },
  ];
  return (
    <ul className="grid grid-cols-5 gap-1" data-head-counts>
      {cells.map((c) => (
        <li
          key={c.label}
          className={`flex min-w-0 flex-col items-center justify-start gap-1 rounded-lg border px-0.5 py-2 text-center ${
            c.n > 0 ? c.tone : "border-border bg-muted text-muted-foreground"
          }`}
        >
          <span className="text-[28px] leading-none font-bold tabular-nums">{c.n}</span>
          <span className="text-[11px] leading-tight font-medium break-words">{c.label}</span>
        </li>
      ))}
    </ul>
  );
}
