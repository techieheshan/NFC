import { decimalToCents, formatCents } from "@/lib/cents";

/*
 * ONE way to say "how many paid what, for which course and month".
 *
 * Pure: no database, no clock. Every screen that shows a "N paid" block (the teacher payslip, the A4 sheet,
 * the Daily Summary per course) feeds its own payment rows through here, so two screens can never group the
 * same money two different ways. It changes nothing about money — it only GROUPS amounts that were already
 * stored on each payment — and every line is `count × unit = total` exactly, because a line is a set of
 * payments with the IDENTICAL stored unit amount (integer cents; no float anywhere).
 *
 * Grouping, in this order: course → billing month (the month paid FOR, never the day it was paid) →
 *   • a COMBO payment: the combo it was charged under (`Combo (name)`), then the unit amount
 *   • any other payment: the fee TIER it was charged at (the real FeeTier label), whether the MONTH was
 *     charged at half (`chargeMode = HALF` is its own line, "Half month"), then the unit amount.
 * A No-charge month is a settled 0.00 month, not a payment, so it never appears; a cancelled payment never
 * appears either (callers should not pass one, and it is dropped here as well).
 */

export type BreakdownPayment = {
  courseId: number;
  /** Display name of the course (the one `courseDisplayName` gives). */
  course: string;
  billingYear: number | null;
  billingMonth: number | null;
  /** The stored charge for this one payment, in integer cents. */
  amountCents: number;
  tier: { code: string; label: string; multiplier: number } | null;
  /** NULL = the full fee. Compared here in code (rule: never `{ not: … }` in SQL). */
  chargeMode: "HALF" | "NO_CHARGE" | null;
  /** The combo this payment was charged under — only when it was really applied. */
  combo: { id: number; name: string } | null;
  cancelled?: boolean;
};

export type BreakdownLine = {
  /** Stable text key of the group. */
  key: string;
  kind: "tier" | "combo";
  /** "Full", "25%", "Half month (Full)", "Combo (Chem Theory + Revision)" — the real labels, never invented. */
  label: string;
  tierCode: string | null;
  halfMonth: boolean;
  count: number;
  unitCents: number;
  /** Always exactly `count × unitCents`. */
  totalCents: number;
};

export type BreakdownMonth = {
  year: number | null;
  month: number | null;
  /** "December 2026", or "No month recorded" for a legacy row. */
  label: string;
  lines: BreakdownLine[];
  count: number;
  totalCents: number;
};

export type CourseBreakdown = {
  courseId: number;
  course: string;
  months: BreakdownMonth[];
  count: number;
  totalCents: number;
};

const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

export const breakdownMonthLabel = (year: number | null, month: number | null) =>
  year !== null && month !== null && month >= 1 && month <= 12 ? `${MONTH_NAMES[month - 1]} ${year}` : "No month recorded";

/** The group a payment lands in, and how that group sorts. */
function classify(p: BreakdownPayment) {
  if (p.combo) {
    return { key: `combo:${p.combo.id}:${p.amountCents}`, group: 1, rank: 0, label: `Combo (${p.combo.name})`, tierCode: null, halfMonth: false, isCombo: true };
  }
  const half = p.chargeMode === "HALF";
  const tierLabel = p.tier?.label ?? "Tier not recorded";
  const tierCode = p.tier?.code ?? null;
  // Full first, then the biggest multiplier first, then by name; a payment with no tier on record goes last of the tiers.
  const rank = p.tier === null ? 1e9 : -p.tier.multiplier;
  return {
    key: `${half ? "half" : "tier"}:${tierCode ?? "none"}:${p.amountCents}`,
    group: half ? 2 : 0,
    rank,
    label: half ? `Half month (${tierLabel})` : tierLabel,
    tierCode,
    halfMonth: half,
    isCombo: false,
  };
}

export function buildCollectionBreakdown(payments: readonly BreakdownPayment[]): CourseBreakdown[] {
  type Acc = { line: BreakdownLine; group: number; rank: number };
  const courses = new Map<number, { course: string; months: Map<string, { year: number | null; month: number | null; lines: Map<string, Acc> }> }>();

  for (const p of payments) {
    if (p.cancelled || p.chargeMode === "NO_CHARGE") continue;
    const course = courses.get(p.courseId) ?? { course: p.course, months: new Map() };
    courses.set(p.courseId, course);
    const hasMonth = p.billingYear !== null && p.billingMonth !== null;
    const monthKey = hasMonth ? `${p.billingYear}-${p.billingMonth}` : "none";
    const month = course.months.get(monthKey) ?? { year: hasMonth ? p.billingYear : null, month: hasMonth ? p.billingMonth : null, lines: new Map() };
    course.months.set(monthKey, month);

    const c = classify(p);
    const acc = month.lines.get(c.key) ?? {
      group: c.group,
      rank: c.rank,
      line: { key: c.key, kind: c.isCombo ? "combo" : "tier", label: c.label, tierCode: c.tierCode, halfMonth: c.halfMonth, count: 0, unitCents: p.amountCents, totalCents: 0 },
    };
    acc.line.count += 1;
    acc.line.totalCents += p.amountCents;
    month.lines.set(c.key, acc);
  }

  return [...courses.entries()]
    .map(([courseId, c]) => {
      const months: BreakdownMonth[] = [...c.months.values()]
        .map((m) => {
          const lines = [...m.lines.values()]
            .sort((a, b) =>
              a.group - b.group ||
              a.rank - b.rank ||
              a.line.label.localeCompare(b.line.label) ||
              b.line.unitCents - a.line.unitCents,
            )
            .map((a) => a.line);
          return {
            year: m.year,
            month: m.month,
            label: breakdownMonthLabel(m.year, m.month),
            lines,
            count: lines.reduce((s, l) => s + l.count, 0),
            totalCents: lines.reduce((s, l) => s + l.totalCents, 0),
          };
        })
        // Oldest month first, so "November" is read before "December"; a row with no month goes first, like the sheet's lines.
        .sort((a, b) => (a.year === null ? 0 : a.year * 12 + a.month!) - (b.year === null ? 0 : b.year * 12 + b.month!));
      return {
        courseId,
        course: c.course,
        months,
        count: months.reduce((s, m) => s + m.count, 0),
        totalCents: months.reduce((s, m) => s + m.totalCents, 0),
      };
    })
    .sort((a, b) => a.course.localeCompare(b.course) || a.courseId - b.courseId);
}

/** `Full ×25 @ 2,000.00 = 50,000.00` */
export const breakdownLineText = (l: BreakdownLine) =>
  `${l.label} ×${l.count} @ ${formatCents(l.unitCents)} = ${formatCents(l.totalCents)}`;

/** `ICT 2027 Theory — December 2026 — 55,000.00` */
export const breakdownSubtotalText = (course: string, m: BreakdownMonth) =>
  `${course} — ${m.label} — ${formatCents(m.totalCents)}`;

/** `December 2026 — 55,000.00`, for a heading that already sits under its course. */
export const breakdownMonthText = (m: BreakdownMonth) => `${m.label} — ${formatCents(m.totalCents)}`;

/** Sum of every group in a set of courses (what tests compare with the sheet's own total). */
export const breakdownTotalCents = (b: readonly CourseBreakdown[]) => b.reduce((s, c) => s + c.totalCents, 0);

/** The slice of a payment row (with its tier, combo and course) the breakdown reads; `amount` is a Prisma Decimal or a plain string. */
export type BreakdownSourceRow = {
  courseId: number | null;
  billingYear: number | null;
  billingMonth: number | null;
  amount: { toFixed(digits: number): string } | string;
  chargeMode: "HALF" | "NO_CHARGE" | null;
  feeTier: { code: string; label: string; multiplier: { toString(): string } | string | number } | null;
  combo: { id: number; name: string } | null;
  comboApplied: boolean;
  cancelled?: boolean;
};

/** Read one stored payment row into the pure shape. A combo counts only when it was really APPLIED (a switched-off combo is a normal-rate payment). */
export function toBreakdownPayment(row: BreakdownSourceRow, course: string): BreakdownPayment {
  return {
    courseId: row.courseId ?? 0,
    course,
    billingYear: row.billingYear,
    billingMonth: row.billingMonth,
    amountCents: decimalToCents(typeof row.amount === "string" ? row.amount : row.amount.toFixed(2)),
    tier: row.feeTier ? { code: row.feeTier.code, label: row.feeTier.label, multiplier: Number(String(row.feeTier.multiplier)) } : null,
    chargeMode: row.chargeMode,
    combo: row.comboApplied && row.combo ? { id: row.combo.id, name: row.combo.name } : null,
    cancelled: row.cancelled,
  };
}
