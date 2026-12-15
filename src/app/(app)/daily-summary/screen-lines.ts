import { decimalToCents, formatCents } from "@/lib/cents";
import { classMonthLines, type BreakdownLine, type CourseBreakdown } from "@/lib/collection-breakdown";
import type { DailySummary } from "@/lib/reports";

/*
 * What the day SCREEN writes from the price breakdown. Pure, and it computes no money of its own: every figure is a stored line's own
 * cents. The A4 document keeps its own wording (`classPriceLines`).
 */

export type ScreenLine = { key: string; month: string; what: string; total: string };

/**
 * One class's price lines: `Dec` + `Full × 1 @ 3,000.00` … `3,000.00`. A combo is just "Combo" unless the class has two different
 * combos, and a half month charged under a combo says so.
 */
export function classScreenLines(breakdown: readonly CourseBreakdown[], courseId: number): ScreenLine[] {
  const rows = classMonthLines(breakdown, courseId);
  // A half month under a combo is labelled "Half month (Combo: name)"; its combo is "Combo (name)" for the purpose of counting combos.
  const comboOf = (l: BreakdownLine) => l.label.replace(/^Half month \(Combo: (.*)\)$/, "Combo ($1)");
  const oneCombo = new Set(rows.filter((r) => r.line.kind === "combo").map((r) => comboOf(r.line))).size === 1;
  const name = (l: BreakdownLine) => {
    if (l.kind !== "combo") return l.label;
    if (!oneCombo) return l.label; // already "Combo (name)" or "Half month (Combo: name)"
    return l.halfMonth ? "Half month (Combo)" : "Combo";
  };
  return rows.map(({ key, month, line }) => ({ key, month, what: `${name(line)} × ${line.count} @ ${formatCents(line.unitCents)}`, total: formatCents(line.totalCents) }));
}

/** "1 student paid 2 months": why the money is more than one month each. Empty when everybody paid one. */
export function repeatNotes(breakdown: readonly CourseBreakdown[], courseId: number): string[] {
  const repeats = breakdown.find((b) => b.courseId === courseId)?.payers.repeats ?? [];
  return repeats.map((r) => `${r.students} student${r.students === 1 ? "" : "s"} paid ${r.months} months`);
}

export type FeeRow = { key: string; tone: "full" | "combo" | "tier" | "half" | "none"; label: string; count: number; total: string };

/**
 * Class fees split by what was charged: Full fee, Combo, Half fee, Half month, No charge. `count` is months paid for. It answers `null`
 * (the screen then shows the plain Class fees line) unless the lines add up to the report's own Class fees to the cent AND hold exactly
 * the report's Half months, so a split that disagrees with the figure above it is never shown.
 */
export function feeRows(report: Pick<DailySummary, "classTotal" | "halfMonths" | "noChargeMonths">, breakdown: readonly CourseBreakdown[] | undefined, noAttendance = 0): FeeRow[] | null {
  const lines = (breakdown ?? []).flatMap((b) => b.months.flatMap((m) => m.lines));
  if (lines.reduce((s, l) => s + l.totalCents, 0) !== decimalToCents(report.classTotal)) return null;
  if (lines.reduce((s, l) => s + (l.halfMonth ? l.count : 0), 0) !== (report.halfMonths?.count ?? 0)) return null;

  const kinds = new Map<string, { order: number; tone: FeeRow["tone"]; label: string; count: number; cents: number }>();
  for (const l of lines) {
    const kind = l.halfMonth
      ? { key: "halfMonth", order: 3, tone: "half" as const, label: "Half month" }
      : l.kind === "combo"
        ? { key: "combo", order: 1, tone: "combo" as const, label: "Combo" }
        : l.tierCode === "FULL"
          ? { key: "FULL", order: 0, tone: "full" as const, label: "Full fee" }
          : { key: `tier:${l.tierCode}`, order: 2, tone: "tier" as const, label: l.tierCode === null ? l.label : `${l.label} fee` };
    const row = kinds.get(kind.key) ?? { order: kind.order, tone: kind.tone, label: kind.label, count: 0, cents: 0 };
    row.count += l.count;
    row.cents += l.totalCents;
    kinds.set(kind.key, row);
  }
  const rows: FeeRow[] = [...kinds]
    .sort(([, a], [, b]) => a.order - b.order || a.label.localeCompare(b.label))
    .map(([key, r]) => ({ key, tone: r.tone, label: r.label, count: r.count, total: formatCents(r.cents) }));

  const free = report.noChargeMonths?.count ?? 0;
  if (free > 0) {
    const unattended = noAttendance <= 0 ? "" : noAttendance >= free ? " · never attended" : ` · ${noAttendance} never attended`;
    rows.push({ key: "noCharge", tone: "none", label: `No charge${unattended}`, count: free, total: "0.00" });
  }
  return rows;
}
