import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { formatCents } from "./cents";
import { signed, summarizeAdjustments, type ReportAdjustment } from "./salary-adjustment-report";

const row = (o: Partial<ReportAdjustment> & { id: number }): ReportAdjustment => ({
  kind: "SHARED_EXPENSE", title: `t${o.id}`, source: "Expense: x", total: "0.00", shared: "0.00", institute: "0.00", cancelled: false, people: [], ...o,
});
const person = (key: string, kind: "teacher" | "staff", name: string, amount: string) => ({ key, kind, name, amount });

describe("salary adjustment report", () => {
  test("totals and each person's net, teachers first; cancelled ones counted nowhere", () => {
    const s = summarizeAdjustments([
      row({ id: 2, kind: "BONUS", total: "5000.00", shared: "1500.50", institute: "3499.50", people: [person("t1", "teacher", "Zed", "1500.50")] }),
      row({ id: 1, total: "6000.00", shared: "3000.10", institute: "2999.90", people: [person("s9", "staff", "Amy", "1000.00"), person("t1", "teacher", "Zed", "2000.10")] }),
      row({ id: 3, cancelled: true, total: "999.00", shared: "999.00", people: [person("t1", "teacher", "Zed", "999.00")] }),
    ]);
    assert.deepEqual(s.items.map((i) => i.id), [1, 2]);
    assert.equal(s.cancelled, 1);
    assert.deepEqual(s.totals, { peoplePay: 300010, peopleGet: 150050, xenonPays: 299990, xenonKeeps: 349950 });
    assert.deepEqual(s.people.map((p) => [p.name, p.taken, p.added, p.net]), [["Zed", 200010, 150050, -49960], ["Amy", 100000, 0, -100000]]);
  });

  test("nothing in the month", () => {
    assert.deepEqual(summarizeAdjustments([]), { items: [], people: [], totals: { peoplePay: 0, peopleGet: 0, xenonPays: 0, xenonKeeps: 0 }, cancelled: 0 });
  });

  test("signs", () => {
    assert.equal(signed(-49960, formatCents), `-${formatCents(49960)}`);
    assert.equal(signed(150050, formatCents), `+${formatCents(150050)}`);
    assert.equal(signed(0, formatCents), formatCents(0));
  });
});
