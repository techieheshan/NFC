import { describe, test } from "node:test";
import assert from "node:assert/strict";

import { adjustmentStory, summarizeAdjustments, type ReportAdjustment } from "./salary-adjustment-report";

const row = (o: Partial<ReportAdjustment> & { id: number }): ReportAdjustment => ({
  kind: "SHARED_EXPENSE", title: `t${o.id}`, total: "0.00", institute: "0.00", cancelled: false, people: [], ...o,
});
const person = (key: string, name: string, amount: string) => ({ key, name, amount });

describe("salary adjustment report", () => {
  test("each person's paid and got; cancelled ones counted nowhere", () => {
    const s = summarizeAdjustments([
      row({ id: 2, kind: "BONUS", people: [person("t1", "Zed", "1500.50")] }),
      row({ id: 1, people: [person("s9", "Amy", "1000.00"), person("t1", "Zed", "2000.10")] }),
      row({ id: 3, cancelled: true, people: [person("t1", "Zed", "999.00")] }),
    ]);
    assert.deepEqual(s.items.map((i) => i.id), [1, 2]);
    assert.equal(s.cancelled, 1);
    assert.deepEqual(s.people.map((p) => [p.name, p.paid, p.got]), [["Amy", 100000, 0], ["Zed", 200010, 150050]]);
  });

  test("a cost: who paid what, adding up to the full cost", () => {
    assert.deepEqual(adjustmentStory(row({ id: 1, title: "Banner", total: "6000.00", institute: "2999.90", people: [person("t1", "Zed", "2000.10"), person("s9", "Amy", "1000.00")] })), {
      kind: "Cost", title: "Banner", peopleLabel: "People pay", people: 300010, totalLabel: "Full cost", total: 600000,
      lines: [{ label: "Zed paid", cents: 200010 }, { label: "Amy paid", cents: 100000 }, { label: "Xenon paid", cents: 299990 }],
    });
  });

  test("a bonus: who got what; a zero Xenon line is left out", () => {
    const story = adjustmentStory(row({ id: 2, kind: "BONUS", total: "1500.00", people: [person("t1", "Zed", "1500.00")] }));
    assert.equal(story.totalLabel, "Money received");
    assert.equal(story.peopleLabel, "People get");
    assert.equal(story.people, 150000);
    assert.deepEqual(story.lines, [{ label: "Zed got", cents: 150000 }]);
  });
});
