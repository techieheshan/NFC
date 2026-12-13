import { test } from "node:test";
import assert from "node:assert/strict";

import { monthGrid } from "./calendar-grid";
import { hrefWith } from "./report-href";

test("monthGrid: whole Sunday-first weeks holding every day of the month once", () => {
  const dec = monthGrid(2026, 12);
  assert.equal(dec.length % 7, 0);
  assert.deepEqual(dec.slice(0, 3), [null, null, "2026-12-01"]); // 1 December 2026 is a Tuesday
  assert.equal(dec.filter(Boolean).length, 31);
  assert.equal(monthGrid(2028, 2).filter(Boolean).length, 29);
  assert.equal(monthGrid(2027, 2).filter(Boolean).length, 28);
});

test("hrefWith: unset filters are left out and values are encoded", () => {
  assert.equal(hrefWith("/reports/not-paid", { month: "2026-12", courseId: undefined, teacherId: null, day: "" }), "/reports/not-paid?month=2026-12");
  assert.equal(hrefWith("/reports/timetable"), "/reports/timetable");
  assert.equal(hrefWith("/x", { a: "b c", n: 3 }), "/x?a=b+c&n=3");
});
