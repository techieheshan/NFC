import { test } from "node:test";
import assert from "node:assert/strict";

import { countFor, courseGroups, courseTitle, filterRows, monthKey, parseShow, stepMonth, studentListHref, studentListPrintHref } from "@/lib/student-list-view";

const row = (courseId: number, course: string, name: string, status: "paid" | "not-paid" | "free", cardNumber: string | null = null) => ({
  courseId, course, name, status, cardNumber,
});

const ROWS = [
  row(2, "Art", "Amal", "paid", "0001-0002"),
  row(2, "Art", "Bimal", "not-paid"),
  row(7, "Art", "Amal", "free"),
  row(3, "Maths", "Chamari", "not-paid"),
];

test("one group per course id, in row order, and the three counts add up to the total", () => {
  const groups = courseGroups(ROWS);
  assert.deepEqual(groups.map((g) => g.courseId), [2, 7, 3]); // two courses share the name "Art" and stay apart
  for (const g of groups) assert.equal(g.paid + g.notPaid + g.free, g.total);
  assert.deepEqual(groups[0], { courseId: 2, course: "Art", total: 2, paid: 1, notPaid: 1, free: 0 });
  assert.equal(groups.reduce((n, g) => n + g.total, 0), ROWS.length);
});

test("a tile's number is exactly the rows its course page would list under the same filter", () => {
  for (const show of ["all", "paid", "not-paid", "free"] as const) {
    for (const g of courseGroups(ROWS)) {
      assert.equal(countFor(g, show), filterRows(ROWS.filter((r) => r.courseId === g.courseId), show, "").length, `${g.courseId} ${show}`);
    }
  }
});

test("search matches every word, in the name or the card number, within the chosen filter", () => {
  assert.equal(filterRows(ROWS, "all", "  aMaL ").length, 2);
  assert.equal(filterRows(ROWS, "paid", "amal").length, 1);
  assert.equal(filterRows(ROWS, "all", "0002").length, 1);
  assert.equal(filterRows(ROWS, "all", "amal zzz").length, 0);
  assert.equal(filterRows(ROWS, "all", "").length, ROWS.length);
});

test("month steps cross the year and stop at the years the address accepts", () => {
  assert.deepEqual(stepMonth(2026, 1, -1), { year: 2025, month: 12 });
  assert.deepEqual(stepMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(stepMonth(2026, 6, 1), { year: 2026, month: 7 });
  assert.equal(stepMonth(2000, 1, -1), null);
  assert.equal(stepMonth(2100, 12, 1), null);
  assert.equal(monthKey(2026, 3), "2026-03");
});

test("links keep the month, teacher and filter; junk filters are ignored", () => {
  assert.equal(studentListHref({ month: "2026-12" }), "/reports/student-list?month=2026-12");
  assert.equal(studentListHref({ month: "2026-12", courseId: 4, teacherId: 9, show: "not-paid" }), "/reports/student-list?courseId=4&teacherId=9&month=2026-12&show=not-paid");
  assert.equal(studentListHref({ month: "2026-12", show: "all" }), "/reports/student-list?month=2026-12");
  assert.equal(parseShow("free"), "free");
  assert.equal(parseShow("everything"), "all");
  assert.equal(parseShow(undefined), "all");
});

test("a composed course name drops its trailing teacher; a typed name is left alone", () => {
  assert.equal(courseTitle("Grade 9 Art Theory (Nimal)", "Nimal"), "Grade 9 Art Theory");
  assert.equal(courseTitle("Grade 9 Art (Group A)", "Nimal"), "Grade 9 Art (Group A)");
  assert.equal(courseTitle("Art", undefined), "Art");
});

test("the print link carries the month, teacher and course, never the on-screen filter", () => {
  assert.equal(studentListPrintHref({ month: "2026-12" }), "/reports/student-list/print?month=2026-12");
  assert.equal(studentListPrintHref({ month: "2026-12", courseId: 4, teacherId: 9 }), "/reports/student-list/print?courseId=4&teacherId=9&month=2026-12");
});
