import assert from "node:assert/strict";
import { test } from "node:test";

import { buildComboFormData, comboClashes, draftProblem, feeCents, feeChanges, type ComboDraft } from "./combo-form";

const draft = (over: Partial<ComboDraft> = {}): ComboDraft => ({
  teacherId: 6,
  name: "ICT Theory+Paper",
  items: [
    { courseId: 11, fee: "2000.00" },
    { courseId: 12, fee: "2200" },
  ],
  ...over,
});

test("feeCents accepts plain amounts only; a blank is NOT zero", () => {
  assert.equal(feeCents("1500"), 150000);
  assert.equal(feeCents("1500.5"), 150050);
  assert.equal(feeCents(" 0 "), 0);
  assert.equal(feeCents("99999999.99"), 9999999999);
  for (const bad of ["", " ", "-1", "1,500", "1e3", "1.234", ".5", "5.", "abc", "100000000", "0x10", "Infinity", "1 500"]) {
    assert.equal(feeCents(bad), null, JSON.stringify(bad));
  }
});

test("the request pairs every course with ITS OWN fee, in order", () => {
  const items = [
    { courseId: 104, fee: "3000" },
    { courseId: 11, fee: "2100.00" },
    { courseId: 114, fee: "0" },
    { courseId: 103, fee: "2800.50" },
  ];
  const form = buildComboFormData(draft({ id: 37, items }))!;
  assert.deepEqual(form.getAll("courseId"), ["104", "11", "114", "103"]);
  assert.deepEqual(form.getAll("comboFee"), ["3000", "2100.00", "0", "2800.50"]);
  assert.equal(form.get("id"), "37");
  assert.equal(form.get("teacherId"), "6");
  assert.equal(form.get("name"), "ICT Theory+Paper");
  assert.equal(buildComboFormData(draft())!.has("id"), false);
});

test("nothing is built for a draft with a problem — above all a blank or unreadable fee", () => {
  const bad: ComboDraft[] = [
    draft({ items: [{ courseId: 11, fee: "2000" }, { courseId: 12, fee: "" }] }),
    draft({ items: [{ courseId: 11, fee: "2000" }, { courseId: 12, fee: "2,000" }] }),
    draft({ items: [{ courseId: 11, fee: "2000" }] }),
    draft({ items: [{ courseId: 11, fee: "2000" }, { courseId: 11, fee: "2000" }] }),
    draft({ name: "   " }),
    draft({ name: "x".repeat(151) }),
    draft({ teacherId: null }),
  ];
  for (const d of bad) {
    assert.equal(buildComboFormData(d), null);
    assert.ok(draftProblem(d));
  }
});

const combo = (id: number, courses: number[], active = true) => ({ id, name: `C${id}`, active, items: courses.map((courseId) => ({ courseId })) });

test("comboClashes names the older combo that always wins, and the ones that only overlap", () => {
  const others = [combo(29, [11, 12]), combo(30, [11, 12]), combo(33, [11, 12], false), combo(37, [11, 103]), combo(40, [98, 99])];
  assert.deepEqual(comboClashes([11, 12], 30, others), { shadowedBy: "C29", shares: ["C37"] });
  assert.deepEqual(comboClashes([12, 11], 29, others), { shadowedBy: null, shares: ["C30", "C37"] });
  // a new combo is the newest, so any active same-set combo wins over it
  assert.equal(comboClashes([11, 12], undefined, others).shadowedBy, "C29");
  assert.deepEqual(comboClashes([98, 100], undefined, others), { shadowedBy: null, shares: ["C40"] });
});

test("feeChanges lists added, removed and changed fees; 1500 and 1500.00 are the same", () => {
  const before = [{ courseId: 1, comboFee: "1500.00" }, { courseId: 2, comboFee: "900.00" }, { courseId: 3, comboFee: "100.00" }];
  assert.deepEqual(feeChanges(before, [{ courseId: 1, fee: "1500" }, { courseId: 2, fee: "950" }, { courseId: 4, fee: "10" }]), [
    { courseId: 2, kind: "fee", from: "900.00", to: "950" },
    { courseId: 4, kind: "added", to: "10" },
    { courseId: 3, kind: "removed", from: "100.00" },
  ]);
});
