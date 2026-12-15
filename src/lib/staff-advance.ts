import type { MonthlyIncome } from "@/lib/report-monthly-income";
import type { DailySummary } from "@/lib/reports";
import type { ChangeItem } from "@/lib/saved-day/changes";
import type { Snapshot } from "@/lib/saved-day/snapshot";

/**
 * Staff advances are ADMIN only (the owner's rule): no other login is shown that one exists, for whom, or why.
 *
 * These functions change only what is SENT OR RENDERED, never what is stored, and never an amount: the money left the drawer, so a
 * non-admin still sees the same totals, with the line reading as an ordinary "Other expense". All are safe to apply twice.
 */
export const seesStaffAdvances = (role: string): boolean => role === "ADMIN";

export const HIDDEN_EXPENSE = "Other expense";

/** A Daily Summary's itemised deductions. */
export function reportFor<T extends Pick<DailySummary, "deductionLines">>(role: string, report: T): T {
  if (seesStaffAdvances(role)) return report;
  return {
    ...report,
    deductionLines: report.deductionLines.map((d) => (d.isStaffAdvance ? { ...d, person: null, reason: HIDDEN_EXPENSE, isStaffAdvance: false } : d)),
  };
}

/** A saved (or live) day's snapshot. */
export function snapshotFor(role: string, snapshot: Snapshot): Snapshot {
  return seesStaffAdvances(role) ? snapshot : { ...snapshot, report: reportFor(role, snapshot.report) };
}

/**
 * A saved day's change log. A stored difference keeps only words, not the staff-advance flag, so for a non-admin EVERY deduction's
 * wording is left out of the log; the counts and amounts stay.
 */
export function changesFor(role: string, items: ChangeItem[]): ChangeItem[] {
  if (seesStaffAdvances(role)) return items;
  return items.map((c) =>
    c.t !== "resaved"
      ? c
      : {
          ...c,
          diffs: c.diffs.map((d) => {
            if (d.label.startsWith("Deduction: ")) return { ...d, label: "Deduction: an expense" };
            if (d.label.startsWith("Deduction of ")) return { ...d, saved: "earlier wording", live: "new wording" };
            return d;
          }),
        },
  );
}

/** The month-end report's expense list. */
export function monthlyIncomeFor(role: string, report: MonthlyIncome): MonthlyIncome {
  if (seesStaffAdvances(role)) return report;
  return {
    ...report,
    expenses: report.expenses.map((e) => (e.isStaffAdvance ? { ...e, reason: HIDDEN_EXPENSE, staff: null, isStaffAdvance: false } : e)),
  };
}
