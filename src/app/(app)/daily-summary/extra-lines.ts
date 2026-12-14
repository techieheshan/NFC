import { formatMoney } from "@/lib/cents";
import type { CourseBreakdown } from "@/lib/collection-breakdown";
import type { DailySummary } from "@/lib/reports";

// ---------------------------------------------------------------------------------------------------------------
// Release 1: the indented "of which" lines under Class fees. ONE source for the day screen, the range screen
// and the A4 document, so they cannot disagree. They return NOTHING when the report has neither a Half nor a
// No-charge month, so a day without them looks exactly as before.
//
// A Half month's amount is already INSIDE Class fees, so it is shown as "of which" and never as a figure to add;
// a No-charge month is 0.00 and says nothing was charged.
// ---------------------------------------------------------------------------------------------------------------

export type OfWhichLine = { key: "half" | "noCharge"; label: string; count: number; total: string };

export function ofWhichLines(
  report: Pick<DailySummary, "halfMonths" | "noChargeMonths">,
  /** How many of the No-charge months had no attendance at all (`noAttendanceCount`). */
  noAttendance = 0,
): OfWhichLine[] {
  const unattended = noAttendance > 0 ? `, ${noAttendance} with no attendance` : "";
  return [
    ...(report.halfMonths
      ? [{ key: "half" as const, count: report.halfMonths.count, label: `of which Half months (${report.halfMonths.count})`, total: formatMoney(report.halfMonths.total) }]
      : []),
    ...(report.noChargeMonths
      ? [{ key: "noCharge" as const, count: report.noChargeMonths.count, label: `No-charge months (${report.noChargeMonths.count}): nothing charged${unattended}`, total: "0.00" }]
      : []),
  ];
}

/** The document's footnote about these months, or null when there are none. */
export function includedMonthsNote(report: Pick<DailySummary, "halfMonths" | "noChargeMonths">): string | null {
  const parts = [
    ...(report.halfMonths ? [`Half months (${report.halfMonths.count}: ${formatMoney(report.halfMonths.total)})`] : []),
    ...(report.noChargeMonths ? [`No-charge months (${report.noChargeMonths.count}: 0.00)`] : []),
  ];
  return parts.length === 0 ? null : `${parts.join(" and ")} are included in the amounts.`;
}

// ---------------------------------------------------------------------------------------------------------------
// Wording for the Admission and Smart card lines (day screen, range screen, A4 document): ONE source, so they
// cannot disagree. Wording only — the data object and its field names (admission, smartCard) are untouched.
// ---------------------------------------------------------------------------------------------------------------

/** The SMART_CARD line. */
export const smartCardLabel = (count: number) => `Smart card replacement (${count})`;

/** Shown under the Admission line. */
export const ADMISSION_NOTE = "Admission includes the first smart card";

// ---------------------------------------------------------------------------------------------------------------
// The reconcile warning (it was on the old screen and was dropped in the redesign; it is back). `reconciles` is a
// flag the data object already carries per course; this only COUNTS the courses where it is false. Nothing here
// touches the data object.
// ---------------------------------------------------------------------------------------------------------------

/** "N row(s) do not reconcile. A payment used a tier outside Full/Half/25%, or a student's enrolment changed. Check these courses.", or null when every course reconciles. */
export function reconcileWarning(report: Pick<DailySummary, "courses">): string | null {
  const n = report.courses.filter((c) => !c.reconciles).length;
  return n === 0 ? null : `${n} row(s) do not reconcile. A payment used a tier outside Full/Half/25%, or a student's enrolment changed. Check these courses.`;
}

// ---------------------------------------------------------------------------------------------------------------
// Job 3: the per-course "who paid" headline. The old line (`Full 10 · 25% 0`) counted STUDENTS per tier but sat next to an
// amount that adds up every PAYMENT, so "Full 10" next to 13,200 read as 10 x the full fee when it was really, say, 10 students
// and 11 payments (one paid two months), or a Half-month payer counted under their tier. The new headline says students AND
// payments, names the tiers from the reference table, and the "who paid what" block below it shows every price. ONE source for
// the day screen and the range screen. A saved day has no breakdown (the snapshot predates it) and keeps the old line.
// ---------------------------------------------------------------------------------------------------------------

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

export type PaidLines = { headline: string; tiers: string | null };

export function paidLines(
  c: Pick<DailySummary["courses"][number], "paidFull" | "paidHalf" | "paidQuarter" | "free">,
  breakdown: CourseBreakdown | undefined,
): PaidLines {
  if (!breakdown) {
    // The old wording, byte for byte.
    const paid = c.paidFull + c.paidHalf + c.paidQuarter;
    return { headline: `${paid} paid · Full ${c.paidFull}${c.paidHalf > 0 ? ` · Half ${c.paidHalf}` : ""} · 25% ${c.paidQuarter} · ${c.free} free`, tiers: null };
  }
  const { students, payments, tiers } = breakdown.payers;
  return {
    headline: `${plural(students, "student", "students")} paid · ${plural(payments, "payment", "payments")}`,
    tiers: `By tier: ${tiers.length === 0 ? "none" : tiers.map((t) => `${t.label} ${t.students}`).join(" · ")} · ${c.free} free`,
  };
}
