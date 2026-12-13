import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  breakdownLineText, breakdownSubtotalText, breakdownTotalCents, buildCollectionBreakdown, type BreakdownPayment,
} from "./collection-breakdown";

const FULL = { code: "FULL", label: "Full", multiplier: 1 };
const HALF = { code: "HALF", label: "Half", multiplier: 0.5 };
const QUARTER = { code: "QUARTER", label: "25%", multiplier: 0.25 };
const THIRD = { code: "THIRD", label: "Staff child", multiplier: 0.333 };

let sid = 0;
const pay = (o: Partial<BreakdownPayment> & { amountCents: number }, times = 1): BreakdownPayment[] =>
  Array.from({ length: times }, () => ({
    courseId: 1, studentId: ++sid, course: "ICT 2027 Theory", billingYear: 2026, billingMonth: 12,
    tier: FULL, chargeMode: null, combo: null, ...o,
  }));

describe("buildCollectionBreakdown", () => {
  it("the brief's example: 25 Full @ 2,000 + 5 Half @ 1,000 = 55,000, in that order", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 100000 }, 5).map((p) => ({ ...p, tier: HALF, amountCents: 100000 })), ...pay({ amountCents: 200000 }, 25)]);
    assert.equal(b.length, 1);
    const m = b[0].months[0];
    assert.deepEqual(m.lines.map(breakdownLineText), ["Full ×25 @ 2,000.00 = 50,000.00", "Half ×5 @ 1,000.00 = 5,000.00"]);
    assert.equal(breakdownSubtotalText("ICT 2027 Theory", m), "ICT 2027 Theory — December 2026 — 55,000.00");
    assert.equal(b[0].totalCents, 5500000);
    assert.equal(b[0].count, 30);
  });

  it("every line is count × unit exactly, and group sums equal the plain sum of the payments", () => {
    const all = [
      ...pay({ amountCents: 133333 }, 7), ...pay({ amountCents: 33333, tier: QUARTER }, 3), ...pay({ amountCents: 100000, chargeMode: "HALF" }, 2),
      ...pay({ amountCents: 200000 }, 4), ...pay({ amountCents: 200000, billingMonth: 11 }, 6), ...pay({ amountCents: 1999, tier: THIRD }, 9),
    ];
    const b = buildCollectionBreakdown(all);
    for (const c of b) for (const m of c.months) for (const l of m.lines) assert.equal(l.count * l.unitCents, l.totalCents);
    assert.equal(breakdownTotalCents(b), all.reduce((s, p) => s + p.amountCents, 0));
    assert.equal(b[0].count, all.length);
  });

  it("a tier outside Full/Half/25% is read from the tier itself and sorted by its multiplier", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 50000, tier: QUARTER }), ...pay({ amountCents: 66600, tier: THIRD }), ...pay({ amountCents: 100000, tier: HALF }), ...pay({ amountCents: 200000 })]);
    assert.deepEqual(b[0].months[0].lines.map((l) => l.label), ["Full", "Half", "Staff child", "25%"]);
  });

  it("a Half month is its own line, named with its tier, and sorts last", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 100000, chargeMode: "HALF" }, 2), ...pay({ amountCents: 100000, tier: HALF }, 3), ...pay({ amountCents: 200000 }, 1)]);
    assert.deepEqual(b[0].months[0].lines.map(breakdownLineText), [
      "Full ×1 @ 2,000.00 = 2,000.00", "Half ×3 @ 1,000.00 = 3,000.00", "Half month (Full) ×2 @ 1,000.00 = 2,000.00",
    ]);
  });

  it("two prices in one tier are two lines, the dearer first", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 180000 }, 2), ...pay({ amountCents: 200000 }, 3)]);
    assert.deepEqual(b[0].months[0].lines.map((l) => [l.unitCents, l.count]), [[200000, 3], [180000, 2]]);
  });

  it("a combo is one line per combo and price, between the tiers and the Half months", () => {
    const combo = { id: 4, name: "Class A + Class B" };
    const b = buildCollectionBreakdown([...pay({ amountCents: 120000, chargeMode: "HALF" }), ...pay({ amountCents: 180000, combo }, 4), ...pay({ amountCents: 200000 }, 2)]);
    assert.deepEqual(b[0].months[0].lines.map(breakdownLineText), [
      "Full ×2 @ 2,000.00 = 4,000.00", "Combo (Class A + Class B) ×4 @ 1,800.00 = 7,200.00", "Half month (Full) ×1 @ 1,200.00 = 1,200.00",
    ]);
  });

  it("cancelled and No-charge payments never appear", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 200000 }, 2), ...pay({ amountCents: 200000, cancelled: true }, 5), ...pay({ amountCents: 0, chargeMode: "NO_CHARGE" }, 3)]);
    assert.equal(b[0].count, 2);
    assert.equal(b[0].totalCents, 400000);
    assert.equal(buildCollectionBreakdown(pay({ amountCents: 0, chargeMode: "NO_CHARGE" }, 3)).length, 0);
  });

  it("November and December paid on one day are two months, oldest first, each with its own subtotal", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 200000, billingMonth: 12 }, 2), ...pay({ amountCents: 200000, billingMonth: 11 }, 3)]);
    assert.deepEqual(b[0].months.map((m) => [m.label, m.totalCents]), [["November 2026", 600000], ["December 2026", 400000]]);
  });

  it("a year boundary sorts by year first, and a legacy row with no month is shown as such, first", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 1, billingYear: 2027, billingMonth: 1 }), ...pay({ amountCents: 1, billingYear: 2026, billingMonth: 12 }), ...pay({ amountCents: 1, billingYear: null, billingMonth: null })]);
    assert.deepEqual(b[0].months.map((m) => m.label), ["No month recorded", "December 2026", "January 2027"]);
  });

  it("a payment with no tier on record is not guessed to be Full", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 200000, tier: null }), ...pay({ amountCents: 200000 })]);
    assert.deepEqual(b[0].months[0].lines.map((l) => l.label), ["Full", "Tier not recorded"]);
  });

  it("courses are separate, in name order, with their own totals", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 100, courseId: 2, course: "Zoology" }), ...pay({ amountCents: 300, courseId: 1, course: "Art" })]);
    assert.deepEqual(b.map((c) => [c.course, c.totalCents]), [["Art", 300], ["Zoology", 100]]);
  });

  it("an empty list is an empty breakdown", () => assert.deepEqual(buildCollectionBreakdown([]), []));

  it("the headcount: one student paying two months is ONE student and TWO payments; free-tier and No-charge rows are not payers", () => {
    const FREE = { code: "FREE", label: "Free", multiplier: 0 };
    const b = buildCollectionBreakdown([
      ...pay({ amountCents: 120000, studentId: 7 }), ...pay({ amountCents: 120000, studentId: 7, billingMonth: 11 }),
      ...pay({ amountCents: 120000 }, 8),
      ...pay({ amountCents: 60000, tier: HALF }, 2), ...pay({ amountCents: 120000, chargeMode: "HALF" }, 1),
      ...pay({ amountCents: 0, tier: FREE }, 3), ...pay({ amountCents: 0, chargeMode: "NO_CHARGE" }, 2),
    ]);
    const p = b[0].payers;
    assert.equal(p.students, 1 + 8 + 2 + 1, "student 7 once, 8 more Full, 2 Half tier, 1 Half-month payer (a Full-tier student)");
    assert.equal(p.payments, 2 + 8 + 2 + 1);
    assert.deepEqual(p.tiers.map((t) => [t.label, t.students]), [["Full", 10], ["Half", 2]], "Half-month payer counts under their own tier, as the Daily Summary always did");
  });

  it("the headcount names tiers from the tier itself and orders them by multiplier", () => {
    const b = buildCollectionBreakdown([...pay({ amountCents: 1, tier: QUARTER }), ...pay({ amountCents: 1, tier: THIRD }), ...pay({ amountCents: 1, tier: HALF }), ...pay({ amountCents: 1 })]);
    assert.deepEqual(b[0].payers.tiers.map((t) => t.label), ["Full", "Half", "Staff child", "25%"]);
  });
});
