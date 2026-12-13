import "@/test-support/no-database";
import "@/test-support/server-stubs";

import { before, describe, test } from "node:test";
import assert from "node:assert/strict";

let lookup: typeof import("@/lib/receipt-lookup");

/*
 * Job 4: how a search box entry is read as a receipt number. Pure — no database. The
 * receipts themselves are checked in receipt-lookup.test.ts.
 */
describe("parseReceiptNumber", () => {
  before(async () => {
    lookup = await import("@/lib/receipt-lookup");
  });

  test("XN-1493, xn1493, xn 1493, XN 1493 and 1493 are all receipt 1493", () => {
    for (const q of ["XN-1493", "xn-1493", "xn1493", "xn 1493", "XN 1493", "XN - 1493", "1493", "  1493  ", " xn-1493 "]) {
      assert.equal(lookup.parseReceiptNumber(q), 1493, JSON.stringify(q));
    }
  });

  test("a single digit is a receipt number too (XN-5 is exact, not a scan)", () => {
    assert.equal(lookup.parseReceiptNumber("5"), 5);
    assert.equal(lookup.parseReceiptNumber("XN-5"), 5);
  });

  test("names, card numbers and other text are NOT receipt numbers", () => {
    for (const q of ["", "  ", "Nimal", "nimal 12", "0186-0002-2000", "0186-0002", "XN-", "XN", "XN-12-3", "12 34", "1e3", "-5", "xnx5", "x1493", "1493x", "XN-1493 Nimal", "٣٤٥"]) {
      assert.equal(lookup.parseReceiptNumber(q), null, JSON.stringify(q));
    }
  });

  test("zero and numbers too big to be an id are refused; leading zeros are read as the number", () => {
    assert.equal(lookup.parseReceiptNumber("0"), null);
    assert.equal(lookup.parseReceiptNumber("XN-0"), null);
    assert.equal(lookup.parseReceiptNumber("1234567890"), null); // 10 digits: beyond any id
    assert.equal(lookup.parseReceiptNumber("00042"), 42);
  });

  test("the limits are the ones the brief names", () => {
    assert.equal(lookup.LAST_RECEIPTS, 10);
    assert.equal(lookup.SEARCH_RECEIPTS, 20);
  });
});

/*
 * Fixes job 1 (12 Dec 2026): the pure parts of the day list — the tile line, the day and cursor that
 * come back from the browser, and the heading. No database.
 */
describe("the day list, pure parts", () => {
  before(async () => {
    lookup = await import("@/lib/receipt-lookup");
  });
  const course = { name: null, grade: { label: "A/L 2027" }, subject: { label: "ICT" }, classType: { label: "Theory" }, teacher: { name: "Mr K" } };
  const row = (o: Record<string, unknown>) => ({ kind: "CLASS" as const, billingYear: 2026, billingMonth: 10, chargeMode: null, feeTier: { label: "Full" }, course, ...o }) as Parameters<typeof lookup.tileLineFor>[0];

  test("a class line reads month · class · tier, with the tier's own name (25% included) and the month mode kept apart", () => {
    assert.deepEqual(lookup.tileLineFor(row({})), { text: "Oct 2026 · A/L 2027 ICT Theory (Mr K) · Full", mode: null });
    assert.deepEqual(lookup.tileLineFor(row({ course: { ...course, name: "ICT 2027 Theory" }, feeTier: { label: "25%" } })), { text: "Oct 2026 · ICT 2027 Theory · 25%", mode: null });
    assert.equal(lookup.tileLineFor(row({ chargeMode: "HALF" })).mode, "HALF");
    assert.equal(lookup.tileLineFor(row({ chargeMode: "NO_CHARGE" })).mode, "NO_CHARGE");
  });

  test("admission and smart card are plain words; a row with no month, tier or course still reads", () => {
    assert.deepEqual(lookup.tileLineFor(row({ kind: "ADMISSION" })), { text: "Admission", mode: null });
    assert.deepEqual(lookup.tileLineFor(row({ kind: "SMART_CARD" })), { text: "Smart card", mode: null });
    assert.deepEqual(lookup.tileLineFor(row({ billingYear: null, billingMonth: null, feeTier: null, course: null })), { text: "Class fee", mode: null });
  });

  test("parseDay accepts only a real calendar day in 2000..2100", () => {
    assert.equal(lookup.parseDay("2026-12-11"), "2026-12-11");
    assert.equal(lookup.parseDay("2028-02-29"), "2028-02-29");
    for (const bad of ["2026-02-30", "2027-02-29", "2026-13-01", "2026-00-10", "1999-12-31", "2101-01-01", "2026-1-1", "26-12-11", "", " 2026-12-11", "2026-12-11 ", null, undefined, 20261211, {}]) {
      assert.equal(lookup.parseDay(bad), null, JSON.stringify(bad));
    }
  });

  test("parseCursor accepts only what the server gave out: an exact ISO instant and a positive whole id", () => {
    const ok = { paidAt: "2026-12-11T08:30:00.123Z", id: 42 };
    assert.deepEqual(lookup.parseCursor(ok), ok);
    for (const bad of [null, undefined, "x", 5, {}, { paidAt: ok.paidAt }, { id: 1 }, { paidAt: "2026-12-11", id: 1 }, { paidAt: "yesterday", id: 1 }, { paidAt: ok.paidAt, id: 0 }, { paidAt: ok.paidAt, id: -3 }, { paidAt: ok.paidAt, id: 1.5 }, { paidAt: ok.paidAt, id: "7" }, { paidAt: 12345, id: 1 }]) {
      assert.equal(lookup.parseCursor(bad), null, JSON.stringify(bad));
    }
  });

  test("the heading: Today, or the weekday and date of the day it fell back to, saying why", () => {
    assert.equal(lookup.dayTitle("2026-12-12", "2026-12-12"), "Today");
    assert.equal(lookup.dayTitle("2026-12-11", "2026-12-12"), "Fri 11 Dec 2026 — no payments today");
    assert.equal(lookup.dayWithWeekday("2026-11-08"), "Sun 8 Nov 2026");
    assert.equal(lookup.dayWithWeekday("2027-01-01"), "Fri 1 Jan 2027");
    assert.equal(lookup.RECEIPT_PAGE, 30);
  });
});
