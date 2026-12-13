import "@/test-support/server-stubs";

import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync } from "node:fs";
import path from "node:path";

import { createElement, Fragment } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import { shapePaymentDetails, type RawPaymentRow } from "@/lib/payment-details";
import { COLUMN_SETS, dayBlocks, footerText, makeSegments } from "@/app/(app)/reports/payment-details/print/blocks";
import { CONTENT_H, MEASURE_W, PAD_SIDE, SHEET_H, SHEET_W } from "@/app/(app)/reports/payment-details/print/geometry";
import { PRINT_CSS } from "@/app/(app)/reports/payment-details/print/print-css";
import { paginateSegments } from "@/app/(app)/reports/payment-details/print/print-view";

/* The Payment details print: pure parts (blocks, geometry, stylesheet, paging) with no browser and no database. */

const row = (o: Partial<RawPaymentRow> & { id: number }): RawPaymentRow => ({
  kind: "CLASS", amount: "1000.00", by: 2026, bm: 11, cm: null, cancelled: false, cancel_reason: null, tref: `R${o.id}`, ref_min: o.id,
  d: "2026-11-02", t: "10:00", student: "Kid", card: "C-1", has_uid: false, cname: "Physics", glabel: null, slabel: null, ctlabel: null, tname: null,
  tier: "Full", tcode: "FULL", taken_by: "Staff", ...o,
});

test("stylesheet: nothing newer than Chrome 102, hex colours only, landscape A4 with no margin, the 58 mm rule undone", () => {
  const css = PRINT_CSS;
  assert.ok(!/(?<![-\w])(?:translate|scale|rotate):/.test(css), "standalone translate/scale/rotate (Chrome 104)");
  assert.ok(!/\d(?:svh|dvh|lvh)\b/.test(css), "svh/dvh/lvh (Chrome 108)");
  for (const bad of [":has(", "@container", "color-mix", "oklch", "oklab", "text-wrap", "field-sizing", "subgrid", "@layer", "rgb(", "hsl(", "@bottom-", "counter(pages)", "mask:", "&"]) {
    assert.ok(!css.includes(bad), bad);
  }
  assert.ok(css.includes("size: A4 landscape") && css.includes("margin: 0"));
  assert.ok(css.includes(`width: ${SHEET_W}px; height: ${SHEET_H}px`), "fixed landscape sheet on screen");
  assert.ok(css.includes("width: 297mm; height: 210mm"), "and in mm in print");
  assert.ok(/body > \*:not\(#xenon-print\) \{ display: revert !important; \}/.test(css));
  assert.ok(css.includes("#xenon-print { display: none !important; }"));
});

test("geometry: measured at the printed content width, and every table's columns add up to exactly that", () => {
  assert.ok(MEASURE_W <= (297 / 25.4) * 96 - 2 * PAD_SIDE, "not wider than the printed content box");
  for (const [name, set] of Object.entries(COLUMN_SETS)) assert.equal(set.reduce((s, x) => s + x, 0), MEASURE_W, name);
  assert.ok(CONTENT_H > 600 && CONTENT_H < SHEET_H);
});

test("a cover plus one segment per day; an empty day says so", () => {
  const d = shapePaymentDetails([row({ id: 1, d: "2026-11-03" })], "2026-11-02", "2026-11-03");
  const segs = makeSegments(d, { generatedText: "x", generatedBy: "Admin" });
  assert.equal(segs.length, 3);
  const empty = renderToStaticMarkup(createElement(Fragment, null, ...segs[1].map((b) => b.render())));
  assert.match(empty, /No payments were recorded on this day\./);
  assert.match(empty, /Monday 2 November 2026/);
});

test("a day's rows: a continuation repeats the header with '(continued)', the total and the cancelled note come only on the last slice, shades and numbers continue", () => {
  const list = shapePaymentDetails(
    [row({ id: 1, tref: "A" }), row({ id: 2, tref: "A" }), row({ id: 3, tref: "B", cancelled: true, cancel_reason: "dup" }), row({ id: 4, tref: "C", cm: "HALF" })],
    "2026-11-02", "2026-11-02",
  ).days[0];
  const rows = dayBlocks(list.d, list.list, list.st)[1];
  const first = renderToStaticMarkup(createElement(Fragment, null, rows.render({ blockId: rows.id, rowStart: 0, rowEnd: 2, continued: false, last: false })));
  const second = renderToStaticMarkup(createElement(Fragment, null, rows.render({ blockId: rows.id, rowStart: 2, rowEnd: 4, continued: true, last: true })));
  assert.ok(!first.includes("Total for") && !first.includes("(continued)"));
  assert.ok(second.includes("Monday 2 November 2026 (continued)") && second.includes("Total for 02 Nov"));
  assert.match(second, /<td class="n">3<\/td>/, "row numbers continue across sheets");
  assert.match(second, /class="b0 canc"/, "the cancelled row keeps the shade of its receipt and is marked");
  assert.match(second, /CANCELLED/);
  assert.match(second, /½ month/);
  assert.match(second, /1 cancelled payment row\(s\), 1,000\.00 in total, are shown in red and are NOT in the totals\./);
  assert.match(first, /class="b1"/);
});

test("paging: every day starts on a new sheet, even when the previous day had room", () => {
  const small = { id: "x", height: 50 };
  const pages = paginateSegments([[{ ...small, id: "cover" }], [{ ...small, id: "d1" }], [{ ...small, id: "d2" }]], CONTENT_H);
  assert.deepEqual(pages.map((p) => p.placements.map((x) => x.blockId)), [["cover"], ["d1"], ["d2"]]);
});

test("the footer names the report and the range", () => {
  assert.equal(footerText("2026-11-01", "2026-11-30"), "Xenon Institute · Payment details report · 2026-11-01 to 2026-11-30");
});

test("no file in these folders has a name Next reads as a route file", () => {
  const reserved = /^(layout|template|default|error|loading|not-found|global-error)\./;
  for (const dir of ["", "print", "csv"]) {
    const files = readdirSync(path.join(process.cwd(), "src", "app", "(app)", "reports", "payment-details", dir));
    for (const f of files) assert.ok(!reserved.test(f), `${dir}/${f}`);
  }
});
