import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { CourseBreakdown } from "@/lib/collection-breakdown";
import type { SummaryCourseRow } from "@/lib/reports";
import { ClassBlock } from "./day-parts";

/* The Daily Summary clean-up: one tight block per class. It draws the data object's own numbers and computes nothing. */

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

test("the class name once with its day total, the teacher once, four tiles with the data object's own counts", () => {
  const out = html();
  assert.equal((out.match(/Chem 2027 Theory/g) ?? []).length, 2, "the heading and the group's aria-label only");
  assert.equal((out.match(/Dulan Silva/g) ?? []).length, 1);
  assert.match(out, /77,300\.00/);
  const tile = (k: string) => new RegExp(`data-tile="${k}"[^>]*><p[^>]*>(\\d+)</p><p[^>]*>([^<]+)</p>`).exec(out)!;
  assert.deepEqual([tile("registered")[1], tile("registered")[2]], ["50", "Registered"]);
  assert.deepEqual([tile("paid")[1], tile("paid")[2]], ["42", "Paid"], "Paid is paidFull + paidHalf + paidQuarter");
  assert.deepEqual([tile("notPaid")[1], tile("notPaid")[2]], ["6", "Not paid"]);
  assert.deepEqual([tile("free")[1], tile("free")[2]], ["2", "Free"]);
  assert.match(out, /text-\[26px\]/);
});

test("the tiles are grey, green, orange, blue and carry their words (colour is never the only signal)", () => {
  const out = html();
  assert.match(out, /data-tile="registered"[^>]*bg-\[#F1EFF6\]/);
  assert.match(out, /data-tile="paid"[^>]*bg-\[#D6F2DF\]/);
  assert.match(out, /data-tile="notPaid"[^>]*bg-\[#FFE9CF\]/);
  assert.match(out, /data-tile="free"[^>]*bg-\[#DCEBFF\]/);
  assert.ok(!/oklch|color-mix|:has\(/.test(out));
});

test("a line per price with a small month word: 'Dec · Full ×6 @ 1,500.00 = 9,000.00'", () => {
  const out = html();
  assert.match(out, />Dec<\/span> · Full ×6 @ 1,500\.00 = 9,000\.00/);
  assert.match(out, />Nov<\/span> · Half month \(Full\) ×1 @ 1,000\.00 = 1,000\.00/);
});

test("no hall, time, code or repeated grey class lines; the old headline and 'By tier' lines are gone", () => {
  const out = html();
  assert.ok(!/By tier|students? paid|payments?<|hall|Hall/.test(out));
  assert.ok(!/\d{1,2}:\d{2}\s?(AM|PM)/.test(out));
});

test("a saved day (no breakdown) shows the tiles only; a course with all zeros still draws four tiles", () => {
  const saved = renderToStaticMarkup(createElement(ClassBlock, { c: row }));
  assert.match(saved, /data-tile="paid"/);
  assert.ok(!/ · Full ×/.test(saved));
  const zero = html({ ...row, registered: 0, paidFull: 0, paidHalf: 0, paidQuarter: 0, notPaid: 0, free: 0, amount: "0.00" }, []);
  assert.equal((zero.match(/data-tile=/g) ?? []).length, 4);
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
