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
  studentId: number;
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
  /** "Full", "25%", "Half month (Full)", "Half month (Combo: Chem Theory + Revision)", "Combo (Chem Theory + Revision)" — the real labels, never invented. */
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

/** Distinct paying students of one tier (labelled from the reference table). */
export type TierStudents = { code: string; label: string; multiplier: number; students: number };

export type CourseBreakdown = {
  courseId: number;
  course: string;
  months: BreakdownMonth[];
  count: number;
  totalCents: number;
  /**
   * The headcount behind the money, counted the way the Daily Summary always counted it: a FREE-tier payment (multiplier 0) is not a
   * payer, and neither is a No-charge month. `students` are distinct people (one who paid two months is ONE), `payments` the rows they
   * made, so "10 students, 11 payments" is visible instead of hidden inside a single "Full 10". `tiers` is distinct students per tier,
   * Full first then by multiplier, the real tier labels (a Half-month payer counts under their own tier, as it always did).
   */
  payers: { students: number; payments: number; tiers: TierStudents[]; repeats?: { months: number; students: number }[] };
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
    // A half month under a combo is its own line, and its label says so (like "Half month (Full)" for a tier), so paper and screen never call it a plain combo.
    const halfCombo = p.chargeMode === "HALF";
    return { key: `${halfCombo ? "combohalf" : "combo"}:${p.combo.id}:${p.amountCents}`, group: 1, rank: 0, label: halfCombo ? `Half month (Combo: ${p.combo.name})` : `Combo (${p.combo.name})`, tierCode: null, halfMonth: halfCombo, isCombo: true };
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

function payersOf(payments: readonly BreakdownPayment[]): CourseBreakdown["payers"] {
  const everyone = new Set<number>();
  const perTier = new Map<string, { label: string; multiplier: number; students: Set<number> }>();
  const monthsOf = new Map<number, number>();
  let rows = 0;
  for (const p of payments) {
    if (p.tier !== null && p.tier.multiplier === 0) continue; // a free-tier row is not a payer
    rows += 1;
    everyone.add(p.studentId);
    monthsOf.set(p.studentId, (monthsOf.get(p.studentId) ?? 0) + 1);
    if (!p.tier) continue;
    const t = perTier.get(p.tier.code) ?? { label: p.tier.label, multiplier: p.tier.multiplier, students: new Set<number>() };
    t.students.add(p.studentId);
    perTier.set(p.tier.code, t);
  }
  const repeats = new Map<number, number>(); // months paid -> how many students paid that many (only 2 and more)
  for (const n of monthsOf.values()) if (n > 1) repeats.set(n, (repeats.get(n) ?? 0) + 1);
  return {
    students: everyone.size,
    ...(repeats.size > 0 ? { repeats: [...repeats].sort(([a], [b]) => a - b).map(([months, students]) => ({ months, students })) } : {}),
    payments: rows,
    tiers: [...perTier]
      .map(([code, t]) => ({ code, label: t.label, multiplier: t.multiplier, students: t.students.size }))
      .sort((a, b) => b.multiplier - a.multiplier || a.label.localeCompare(b.label)),
  };
}

export function buildCollectionBreakdown(payments: readonly BreakdownPayment[]): CourseBreakdown[] {
  type Acc = { line: BreakdownLine; group: number; rank: number };
  type CourseAcc = { course: string; payments: BreakdownPayment[]; months: Map<string, { year: number | null; month: number | null; lines: Map<string, Acc> }> };
  const courses = new Map<number, CourseAcc>();

  for (const p of payments) {
    if (p.cancelled || p.chargeMode === "NO_CHARGE") continue;
    const course: CourseAcc = courses.get(p.courseId) ?? { course: p.course, payments: [], months: new Map() };
    courses.set(p.courseId, course);
    course.payments.push(p);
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
        payers: payersOf(c.payments),
      };
    })
    .sort((a, b) => a.course.localeCompare(b.course) || a.courseId - b.courseId);
}

/** `Full ×25 @ 2,000.00 = 50,000.00` */
export const breakdownLineText = (l: BreakdownLine) =>
  `${l.label} ×${l.count} @ ${formatCents(l.unitCents)} = ${formatCents(l.totalCents)}`;

const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));

/** One class's price lines, oldest month first, each with its small month word. The year is added only when the class has months of two years. */
export function classMonthLines(breakdown: readonly CourseBreakdown[], courseId: number): { key: string; month: string; line: BreakdownLine }[] {
  const months = breakdown.filter((b) => b.courseId === courseId).flatMap((b) => b.months);
  const manyYears = new Set(months.map((m) => m.year)).size > 1;
  return months.flatMap((m) =>
    m.lines.map((line) => ({
      key: `${m.year}-${m.month}-${line.key}`,
      month: m.month ? `${MONTH_SHORT[m.month - 1]}${manyYears && m.year ? ` ${String(m.year).slice(2)}` : ""}` : "No month",
      line,
    })),
  );
}

/** One class's price lines as the A4 sheet writes them: `Dec` + `Full ×6 @ 1,500.00 = 9,000.00`. */
export function classPriceLines(breakdown: readonly CourseBreakdown[], courseId: number): { key: string; month: string; text: string }[] {
  return classMonthLines(breakdown, courseId).map(({ key, month, line }) => ({ key, month, text: breakdownLineText(line) }));
}

/** Only the classes whose lines add up to the figure shown beside them: a sum that disagrees with its class is left off, never shown. */
export const breakdownMatching = (breakdown: readonly CourseBreakdown[], courses: readonly { courseId: number; amount: string }[]) =>
  breakdown.filter((b) => courses.some((c) => c.courseId === b.courseId && decimalToCents(c.amount) === b.totalCents));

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
  studentId: number;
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
    studentId: row.studentId,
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
