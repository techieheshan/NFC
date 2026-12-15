import { test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";

import { COLUMN_SETS, makeSegments } from "@/app/(app)/reports/student-list/print/blocks";
import { MEASURE_W } from "@/app/(app)/reports/student-list/print/geometry";
import { PRINT_CSS } from "@/app/(app)/reports/student-list/print/print-css";
import type { StudentListReport, StudentListRow } from "@/lib/report-student-list";

/* The Student list print: every row once, the totals the server gave, and a stylesheet the old terminal can read. */

const row = (studentId: number, courseId: number, course: string, name: string, status: StudentListRow["status"]): StudentListRow => ({
  studentId, courseId, course, name, status, cardNumber: status === "free" ? null : `0001-${studentId}`,
});

const ROWS = [
  row(1, 2, "Art (Nimal)", "Amal", "paid"),
  row(2, 2, "Art (Nimal)", "කමල්", "not-paid"),
  row(3, 5, "Maths", "Chamari", "free"),
];

const report = (over: Partial<StudentListReport> = {}): StudentListReport => ({
  course: null, heading: "All courses (2)", allCourses: true, year: 2026, month: 12, label: "December 2026", rows: ROWS,
  totals: { registered: 3, paid: 1, notPaid: 1, free: 1, reconciles: true }, blocked: false, ...over,
});

const META = { generatedText: "13 December 2026 at 12:00", generatedBy: "Test" };
const html = (r: StudentListReport) => makeSegments(r, { 2: "Nimal", 5: "Sunil" }, META).flat().map((b) => renderToStaticMarkup(b.render())).join("").replace(/<!-- -->/g, "");

test("every student is listed once, under their course, with the status the report gave", () => {
  const out = html(report());
  for (const r of ROWS) assert.equal(out.split(`>${r.name}<`).length - 1, 1, r.name);
  assert.equal((out.match(/c-paid/g) ?? []).length, 1);
  assert.equal((out.match(/c-notpaid/g) ?? []).length, 1);
  assert.equal((out.match(/class="chip c-free"/g) ?? []).length, 1);
  assert.ok(out.includes("Summary by course"));
  assert.ok(out.includes(">Art<"), "the teacher is not repeated in the course title");
  assert.ok(!out.includes("TOTALS DO NOT RECONCILE"));
  assert.ok(out.includes("December 2026 · All courses<"), "no count that could disagree with the summary");
});

test("when every course on the sheet is one teacher's, the band names them", () => {
  assert.ok(html(report({ rows: ROWS.slice(0, 2) })).includes("December 2026 · Nimal · all courses"));
});

test("a totals mismatch is said on paper too", () => {
  assert.ok(html(report({ totals: { registered: 3, paid: 1, notPaid: 1, free: 0, reconciles: false } })).includes("TOTALS DO NOT RECONCILE"));
});

test("one course: no summary table, and its own name in the band", () => {
  const one = report({ allCourses: false, course: { id: 2, name: "Art (Nimal)", teacher: "Nimal" }, rows: ROWS.slice(0, 2) });
  const out = html(one);
  assert.ok(!out.includes("Summary by course"));
  assert.ok(out.includes("Art (Nimal) · Nimal"));
  assert.ok(!out.includes("Chamari"));
});

test("nobody enrolled says so", () => {
  assert.ok(html(report({ rows: [], totals: { registered: 0, paid: 0, notPaid: 0, free: 0, reconciles: true } })).includes("Nobody is actively enrolled."));
});

test("columns add up to the measured width, and the stylesheet has nothing newer than Chrome 102", () => {
  for (const w of Object.values(COLUMN_SETS)) assert.equal(w.reduce((a, b) => a + b, 0), MEASURE_W);
  assert.ok(!/(?<![-\w])(?:translate|scale|rotate):/.test(PRINT_CSS));
  assert.ok(!/\d(?:svh|dvh|lvh)\b/.test(PRINT_CSS));
  for (const bad of [":has(", "@container", "color-mix", "oklch", "oklab", "text-wrap", "rgb(", "hsl(", "@layer"]) assert.ok(!PRINT_CSS.includes(bad), bad);
  assert.ok(PRINT_CSS.includes("A4 portrait"));
});
