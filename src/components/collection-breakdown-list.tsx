import { breakdownLineText, breakdownMonthText, breakdownSubtotalText, type CourseBreakdown } from "@/lib/collection-breakdown";

/**
 * "Who paid what", as plain text under a course-month heading:
 *
 *   ICT 2027 Theory — December 2026 — 55,000.00
 *     Full ×25 @ 2,000.00 = 50,000.00
 *     Half ×5 @ 1,000.00 = 5,000.00
 *
 * One component for the Payslips screen, the A4 payslip and the Daily Summary, so the three read the same. It
 * draws what `buildCollectionBreakdown` made and computes nothing. No client JS, no icons: text wraps at 360 px
 * and prints as text.
 */
export function CollectionBreakdownList({
  breakdown,
  className = "",
  headingClass = "font-medium",
  lineClass = "text-muted-foreground",
  showCourse = true,
}: {
  breakdown: readonly CourseBreakdown[];
  className?: string;
  headingClass?: string;
  lineClass?: string;
  /** Leave the course name out of each heading when the screen already shows it (the Daily Summary's course card). */
  showCourse?: boolean;
}) {
  if (breakdown.length === 0) return null;
  return (
    <div className={`space-y-2 ${className}`}>
      {breakdown.flatMap((c) =>
        c.months.map((m) => (
          <div key={`${c.courseId}-${m.year ?? 0}-${m.month ?? 0}`} data-breakdown-month>
            <p className={`${headingClass} break-words`}>
              {showCourse ? breakdownSubtotalText(c.course, m) : breakdownMonthText(m)}
            </p>
            <ul className={`${lineClass} mt-0.5 space-y-0.5 pl-3`}>
              {m.lines.map((l) => (
                <li key={l.key} className="break-words tabular-nums">{breakdownLineText(l)}</li>
              ))}
            </ul>
          </div>
        )),
      )}
    </div>
  );
}
