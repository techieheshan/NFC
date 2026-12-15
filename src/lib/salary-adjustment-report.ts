import { decimalToCents } from "./cents";

/**
 * Reports > Salary adjustments: one payroll month, what happened to the money of each adjustment. A common sheet the institute
 * shows to teachers who ask (each person's own lines are on their payslip). Pure, in integer cents, over the stored amounts:
 * nothing is worked out again from fees or shares. A cancelled adjustment is counted nowhere.
 */
export type ReportAdjustment = {
  id: number;
  kind: "SHARED_EXPENSE" | "BONUS";
  title: string;
  total: string;
  institute: string;
  cancelled: boolean;
  people: { key: string; name: string; amount: string }[];
};

/** `paid` = their part of costs; `got` = their bonuses. */
export type PersonTotal = { key: string; name: string; paid: number; got: number };

export function summarizeAdjustments<T extends ReportAdjustment>(rows: T[]) {
  const items = rows.filter((r) => !r.cancelled).sort((a, b) => a.id - b.id);
  const by = new Map<string, PersonTotal>();
  for (const r of items) {
    for (const p of r.people) {
      const t = by.get(p.key) ?? { key: p.key, name: p.name, paid: 0, got: 0 };
      t[r.kind === "BONUS" ? "got" : "paid"] += decimalToCents(p.amount);
      by.set(p.key, t);
    }
  }
  return { items, people: [...by.values()].sort((a, b) => a.name.localeCompare(b.name)), cancelled: rows.length - items.length };
}

/** One adjustment in everyday words, the same on the screen and on paper: each line, then the full amount the lines add up to. */
export function adjustmentStory(r: ReportAdjustment) {
  const bonus = r.kind === "BONUS";
  const verb = bonus ? "got" : "paid";
  const lines = r.people.map((p) => ({ label: `${p.name} ${verb}`, cents: decimalToCents(p.amount) }));
  const xenon = decimalToCents(r.institute);
  if (xenon !== 0) lines.push({ label: bonus ? "Xenon kept" : "Xenon paid", cents: xenon });
  const people = r.people.reduce((sum, p) => sum + decimalToCents(p.amount), 0);
  return {
    kind: bonus ? ("Bonus" as const) : ("Cost" as const),
    title: r.title,
    lines,
    /** What the people themselves pay / get, before Xenon's own part: the old "People pay" / "People get" figure. */
    peopleLabel: bonus ? "People get" : "People pay",
    people,
    totalLabel: bonus ? "Money received" : "Full cost",
    total: decimalToCents(r.total),
  };
}
