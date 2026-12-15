import { test } from "node:test";
import assert from "node:assert/strict";

import { buildCollectionBreakdown, classPriceLines, type BreakdownPayment } from "@/lib/collection-breakdown";
import { classScreenLines, feeRows, repeatNotes } from "./screen-lines";

/* The day screen's split of Class fees and its price lines, over made-up rows. */

const full = { code: "FULL", label: "Full", multiplier: 1 };
const half = { code: "HALF", label: "Half", multiplier: 0.5 };
const combo = { id: 7, name: "Theory + Paper" };
let student = 0;
const pay = (p: Partial<BreakdownPayment>): BreakdownPayment => ({
  courseId: 1, studentId: ++student, course: "Chem", billingYear: 2026, billingMonth: 12, amountCents: 300_000, tier: full, chargeMode: null, combo: null, ...p,
});
const report = (classTotal: string, halves = 0, free = 0) => ({
  classTotal,
  ...(halves ? { halfMonths: { count: halves, total: "0.00" } } : {}),
  ...(free ? { noChargeMonths: { count: free } } : {}),
});

const day = buildCollectionBreakdown([
  pay({}),
  pay({ combo, amountCents: 200_000 }),
  pay({ combo, amountCents: 200_000 }),
  pay({ combo, amountCents: 100_000, chargeMode: "HALF" }),
  pay({ tier: half, amountCents: 150_000 }),
  pay({ amountCents: 150_000, chargeMode: "HALF" }),
  pay({ amountCents: 0, chargeMode: "NO_CHARGE" }),
]);

test("a half month under a combo says so on the screen and on the A4 sheet", () => {
  assert.deepEqual(classScreenLines(day, 1).map((l) => `${l.what} = ${l.total}`), [
    "Full × 1 @ 3,000.00 = 3,000.00",
    "Half × 1 @ 1,500.00 = 1,500.00",
    "Combo × 2 @ 2,000.00 = 4,000.00",
    "Half month (Combo) × 1 @ 1,000.00 = 1,000.00",
    "Half month (Full) × 1 @ 1,500.00 = 1,500.00",
  ]);
  const paper = classPriceLines(day, 1).map((l) => l.text);
  assert.ok(paper.includes("Combo (Theory + Paper) ×2 @ 2,000.00 = 4,000.00"));
  assert.ok(paper.includes("Half month (Combo: Theory + Paper) ×1 @ 1,000.00 = 1,000.00"));
});

test("two different combos in one class keep their names", () => {
  const b = buildCollectionBreakdown([pay({ combo, amountCents: 200_000 }), pay({ combo: { id: 8, name: "Theory + Revision" }, amountCents: 180_000 })]);
  assert.deepEqual(classScreenLines(b, 1).map((l) => l.what.split(" × ")[0]).sort(), ["Combo (Theory + Paper)", "Combo (Theory + Revision)"]);
  const h = buildCollectionBreakdown([pay({ combo, amountCents: 200_000 }), pay({ combo: { id: 8, name: "Theory + Revision" }, amountCents: 90_000, chargeMode: "HALF" })]);
  assert.deepEqual(classScreenLines(h, 1).map((l) => l.what.split(" × ")[0]).sort(), ["Combo (Theory + Paper)", "Half month (Combo: Theory + Revision)"]);
});

test("Class fees split: Full fee, Combo, Half fee, Half month, No charge; the counts are months and the money adds up", () => {
  assert.deepEqual(feeRows(report("11000.00", 2, 2), day, 2)!.map((r) => [r.label, r.count, r.total]), [
    ["Full fee", 1, "3,000.00"],
    ["Combo", 2, "4,000.00"],
    ["Half fee", 1, "1,500.00"],
    ["Half month", 2, "2,500.00"],
    ["No charge · never attended", 2, "0.00"],
  ]);
  assert.equal(feeRows(report("11000.00", 2, 2), day, 1)!.at(-1)!.label, "No charge · 1 never attended");
  assert.equal(feeRows(report("11000.00", 2, 2), day, 0)!.at(-1)!.label, "No charge");
});

test("a split that disagrees with the report is never shown: money a cent off, a Half count off, or no breakdown", () => {
  assert.equal(feeRows(report("11000.01", 2), day), null);
  assert.equal(feeRows(report("11000.00", 1), day), null);
  assert.equal(feeRows(report("11000.00", 2), undefined), null);
  assert.deepEqual(feeRows(report("0.00"), []), []);
});

test("paid more than one month: counted per class, only for two months or more", () => {
  const b = buildCollectionBreakdown([pay({ studentId: 900, billingMonth: 11 }), pay({ studentId: 900 }), pay({ studentId: 901 })]);
  assert.deepEqual(repeatNotes(b, 1), ["1 student paid 2 months"]);
  assert.deepEqual(repeatNotes(day, 1), []);
  assert.equal(day[0].payers.repeats, undefined, "absent when there is nothing to say");
});
