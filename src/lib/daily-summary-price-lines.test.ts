import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";

import { breakdownMatching, buildCollectionBreakdown, classPriceLines, type BreakdownPayment } from "./collection-breakdown";

/* The price lines under a class: one wording for the screen and the sheet, and never a sum that disagrees with its class. */

const full = { code: "FULL", label: "Full", multiplier: 1 };
const half = { code: "HALF", label: "Half", multiplier: 0.5 };
const pay = (p: Partial<BreakdownPayment>): BreakdownPayment => ({
  courseId: 1, studentId: 1, course: "ICT", billingYear: 2026, billingMonth: 12, amountCents: 300_000, tier: full, chargeMode: null, combo: null, ...p,
});

test("month word, price, count and total; the year only when two years are mixed", () => {
  const one = buildCollectionBreakdown([pay({}), pay({ studentId: 2 }), pay({ studentId: 3, tier: half, amountCents: 150_000 })]);
  assert.deepEqual(classPriceLines(one, 1).map((l) => `${l.month} · ${l.text}`), [
    "Dec · Full ×2 @ 3,000.00 = 6,000.00",
    "Dec · Half ×1 @ 1,500.00 = 1,500.00",
  ]);
  const two = buildCollectionBreakdown([pay({}), pay({ billingYear: 2027, billingMonth: 1 })]);
  assert.deepEqual(classPriceLines(two, 1).map((l) => l.month), ["Dec 26", "Jan 27"]);
  assert.deepEqual(classPriceLines(one, 99), []);
});

test("a class keeps its lines only when they add up to the amount beside it", () => {
  const b = buildCollectionBreakdown([pay({}), pay({ courseId: 2, course: "Maths" })]);
  const kept = breakdownMatching(b, [{ courseId: 1, amount: "3000.00" }, { courseId: 2, amount: "4500.00" }]);
  assert.deepEqual(kept.map((c) => c.courseId), [1]);
});

test("the printed sheet carries the same lines as the screen, in the class's own row", async () => {
  const { buildDocModel } = await import("@/app/(app)/daily-summary/document/model");
  const { makeBlocks } = await import("@/app/(app)/daily-summary/document/blocks");
  const { renderToStaticMarkup } = await import("react-dom/server");
  const { Fragment, createElement } = await import("react");
  const zero = { count: 0, total: "0.00" };
  const report = {
    from: "2026-12-15", to: "2026-12-15", courses: [{ courseId: 1, course: "ICT", teacher: "T", registered: 2, paidFull: 2, paidHalf: 0, paidQuarter: 0, notPaid: 0, free: 0, amount: "6000.00", reconciles: true }],
    classTotal: "6000.00", admission: zero, smartCard: zero, totalCollected: "6000.00", deductions: { teacherAdvances: "0.00", xenonExpenses: "0.00", total: "0.00" }, net: "6000.00", deductionLines: [],
  } as unknown as Parameters<typeof buildDocModel>[0]["report"];
  const base = { report, cancelled: { receipts: 0, total: "0.00" }, generated: { date: "2026-12-15", time: "09:00" }, generatedBy: "N" };
  const breakdown = buildCollectionBreakdown([pay({}), pay({ studentId: 2 })]);

  const model = buildDocModel({ ...base, breakdown });
  assert.deepEqual(model.courses[0].lines, ["Dec · Full ×2 @ 3,000.00 = 6,000.00"]);
  assert.equal("lines" in buildDocModel(base).courses[0], false, "no breakdown, no field: the row is what it was");

  const courses = makeBlocks(model).find((b) => b.id === "courses")!;
  const html = renderToStaticMarkup(createElement(Fragment, null, courses.render()));
  assert.match(html, /<tbody data-row="true"><tr class="top">.*<tr class="lines"><td colSpan="8"><div>Dec · Full ×2 @ 3,000\.00 = 6,000\.00<\/div><\/td><\/tr><\/tbody>/);
});
