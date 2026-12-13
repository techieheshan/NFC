import "@/test-support/no-database";
import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { PayslipSheet } from "@/app/(app)/payslips/voucher/sheet";
import { buildCollectionBreakdown } from "@/lib/collection-breakdown";
import type { Payslip } from "@/lib/payslips";

/*
 * Job 2: the A4 payslip gains a "Who paid what" block UNDER the table. Nothing that was printed before moves or
 * disappears: the sheet WITHOUT a breakdown is exactly what it was, and the sheet WITH one still contains the whole
 * old markup (the table, every figure) unchanged.
 */

const FULL = { code: "FULL", label: "Full", multiplier: 1 };
const HALF = { code: "HALF", label: "Half", multiplier: 0.5 };
let sid = 0;
const row = (amountCents: number, tier = FULL, billingMonth = 12) => ({
  courseId: 1, studentId: ++sid, course: "ICT 2027 Theory", billingYear: 2026, billingMonth, amountCents, tier, chargeMode: null, combo: null,
});
const lines: Payslip["lines"] = [
  { courseId: 1, course: "ICT 2027 Theory", billingLabel: "Dec 2026", billingOrder: 24324, cards: 25, rate: "2000.00", gross: "50000.00", sharePercent: "25.00", instituteShare: "12500.00", teacherShare: "37500.00" },
  { courseId: 1, course: "ICT 2027 Theory", billingLabel: "Dec 2026", billingOrder: 24324, cards: 5, rate: "1000.00", gross: "5000.00", sharePercent: "25.00", instituteShare: "1250.00", teacherShare: "3750.00" },
];
const base: Payslip = {
  teacherId: 1, teacher: "Mr. A", courses: [], payingStudents: 30, lines, lineCards: 30, advanceLines: [], tierCounts: [],
  totalCollected: "55000.00", totalInstituteShare: "13750.00", totalTeacherShare: "41250.00", advances: "0.00", finalSalary: "41250.00",
};
const render = (s: Payslip) =>
  renderToStaticMarkup(createElement(PayslipSheet, { slip: s, teacher: { name: "Mr. A", nic: null, phone: null }, monthLabel: "Dec 2026", range: "2026-12-01 → 2026-12-31" }));
const breakdown = buildCollectionBreakdown([...Array.from({ length: 25 }, () => row(200000)), ...Array.from({ length: 5 }, () => row(100000, HALF))]);

test("with a breakdown the sheet says who paid what, in the brief's words", () => {
  const out = render({ ...base, breakdown });
  assert.match(out, /Who paid what/);
  assert.match(out, /ICT 2027 Theory — December 2026 — 55,000\.00/);
  assert.match(out, /Full ×25 @ 2,000\.00 = 50,000\.00/);
  assert.match(out, /Half ×5 @ 1,000\.00 = 5,000\.00/);
});

test("without one the sheet is exactly what it was; with one, everything it printed before is still there, unchanged", () => {
  const plain = render(base);
  const rich = render({ ...base, breakdown });
  assert.ok(!plain.includes("Who paid what"));
  // The old markup is a prefix up to the new block and a suffix after it: the block is the only insertion.
  const start = rich.indexOf('<div class="mt-4 text-[11px]">');
  const end = rich.indexOf('<div class="payslip-bottom mt-5 flex flex-wrap');
  assert.ok(start > 0 && end > start);
  assert.equal(rich.slice(0, start) + rich.slice(end), plain);
});

test("an empty slip prints no breakdown block", () => {
  assert.ok(!render({ ...base, lines: [], lineCards: 0, breakdown: [] }).includes("Who paid what"));
});
