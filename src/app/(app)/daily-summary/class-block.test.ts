import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { CourseBreakdown } from "@/lib/collection-breakdown";
import type { SummaryCourseRow } from "@/lib/reports";
import { ClassBlock } from "./day-parts";

/* The Daily Summary clean-up: one tight block per class. It draws the data object's own numbers and computes no money. */

const row: SummaryCourseRow = {
  courseId: 1, course: "Chem 2027 Theory", teacher: "Dulan Silva", registered: 50, paidFull: 34, paidHalf: 5, paidQuarter: 3, notPaid: 6, free: 2, amount: "77300.00", reconciles: true,
};
const breakdown: CourseBreakdown[] = [{
  courseId: 1, course: "Chem 2027 Theory", count: 3, totalCents: 1_000_000,
  payers: { students: 42, payments: 45, tiers: [] },
  months: [
    { year: 2026, month: 12, label: "December 2026", count: 2, totalCents: 900_000, lines: [
      { key: "t-FULL-150000", kind: "tier", label: "Full", tierCode: "FULL", halfMonth: false, count: 6, unitCents: 150_000, totalCents: 900_000 },
    ] },
    { year: 2026, month: 11, label: "November 2026", count: 1, totalCents: 100_000, lines: [
      { key: "t-HALF-100000", kind: "tier", label: "Half month (Full)", tierCode: "FULL", halfMonth: true, count: 1, unitCents: 100_000, totalCents: 100_000 },
    ] },
  ],
}];
const html = (c = row, b: CourseBreakdown[] | undefined = breakdown) => renderToStaticMarkup(createElement(ClassBlock, { c, breakdown: b }));

test("the class name once with its day total, the teacher once, and how many students paid (no Registered / Not paid / Free)", () => {
  const out = html();
  assert.equal((out.match(/Chem 2027 Theory/g) ?? []).length, 1, "the heading only");
  assert.equal((out.match(/Dulan Silva/g) ?? []).length, 1);
  assert.match(out, /77,300\.00/);
  assert.match(out, /data-paid="true"[^>]*>42 students paid</, "paidFull + paidHalf + paidQuarter");
  assert.ok(!/Registered|Not paid|Free|data-tile/.test(out));
  assert.match(html({ ...row, paidFull: 1, paidHalf: 0, paidQuarter: 0 }), />1 student paid</);
  assert.ok(!/oklch|color-mix|:has\(/.test(out));
});

test("a line per price with a small month word, its total at the right", () => {
  const out = html();
  assert.match(out, />Dec<\/span> Full × 6 @ 1,500\.00<\/span><span[^>]*>9,000\.00</);
  assert.match(out, />Nov<\/span> Half month \(Full\) × 1 @ 1,000\.00<\/span><span[^>]*>1,000\.00</);
});

test("students who paid more than one month are said in words", () => {
  const b: CourseBreakdown[] = [{ ...breakdown[0], payers: { students: 42, payments: 45, tiers: [], repeats: [{ months: 2, students: 1 }, { months: 3, students: 2 }] } }];
  const out = html(row, b);
  assert.match(out, />1 student paid 2 months</);
  assert.match(out, />2 students paid 3 months</);
  assert.ok(!/months</.test(html()), "nothing when everybody paid one");
});

test("no hall, time, code or repeated grey class lines; the old headline and 'By tier' lines are gone", () => {
  const out = html();
  assert.ok(!/By tier|payments?<|hall|Hall/.test(out));
  assert.ok(!/\d{1,2}:\d{2}\s?(AM|PM)/.test(out));
});

test("without a breakdown the course still says how many students paid, and draws no price lines", () => {
  const saved = renderToStaticMarkup(createElement(ClassBlock, { c: row }));
  assert.match(saved, />42 students paid</);
  assert.ok(!/ × /.test(saved));
});

test("a range across two years adds a two-digit year to the month word", () => {
  const b: CourseBreakdown[] = [{ ...breakdown[0], months: [
    { ...breakdown[0].months[0], year: 2026, month: 1 },
    { ...breakdown[0].months[1], year: 2025, month: 12 },
  ] }];
  const out = html(row, b);
  assert.match(out, />Jan 26<\/span>/);
  assert.match(out, />Dec 25<\/span>/);
});
