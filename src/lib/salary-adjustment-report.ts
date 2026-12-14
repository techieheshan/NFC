import { decimalToCents } from "./cents";

/**
 * Reports > Salary adjustments: one payroll month, how the money was divided. Pure, in integer cents, over the stored amounts
 * (nothing is worked out again from fees or shares). A cancelled adjustment is counted nowhere; only how many there were is kept.
 */
export type ReportAdjustment = {
  id: number;
  kind: "SHARED_EXPENSE" | "BONUS";
  title: string;
  source: string;
  total: string;
  shared: string;
  institute: string;
  cancelled: boolean;
  people: { key: string; kind: "teacher" | "staff"; name: string; amount: string }[];
};

export type PersonTotal = { key: string; kind: "teacher" | "staff"; name: string; taken: number; added: number; net: number };

export function summarizeAdjustments<T extends ReportAdjustment>(rows: T[]) {
  const items = rows.filter((r) => !r.cancelled).sort((a, b) => a.id - b.id);
  const totals = { peoplePay: 0, peopleGet: 0, xenonPays: 0, xenonKeeps: 0 };
  const by = new Map<string, PersonTotal>();
  for (const r of items) {
    const expense = r.kind === "SHARED_EXPENSE";
    totals[expense ? "peoplePay" : "peopleGet"] += decimalToCents(r.shared);
    totals[expense ? "xenonPays" : "xenonKeeps"] += decimalToCents(r.institute);
    for (const p of r.people) {
      const t = by.get(p.key) ?? { key: p.key, kind: p.kind, name: p.name, taken: 0, added: 0, net: 0 };
      const cents = decimalToCents(p.amount);
      if (expense) t.taken += cents;
      else t.added += cents;
      t.net = t.added - t.taken;
      by.set(p.key, t);
    }
  }
  // teachers first, then staff, each by name
  const people = [...by.values()].sort((a, b) => (a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "teacher" ? -1 : 1));
  return { items, people, totals, cancelled: rows.length - items.length };
}

/** "-2,000.00" for money taken, "+1,500.00" for money added. */
export const signed = (cents: number, format: (c: number) => string) => `${cents < 0 ? "-" : cents > 0 ? "+" : ""}${format(Math.abs(cents))}`;
