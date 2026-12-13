import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  allDays, csvFileName, dayLong, dayShort, money, monthRange, paymentDetailsCsv, resolvePaymentRange, shapePaymentDetails, statsOf, tierKey, weekStart,
  MAX_CSV_DAYS, MAX_SCREEN_DAYS, type RawPaymentRow,
} from "@/lib/payment-details";

const row = (o: Partial<RawPaymentRow> & { id: number }): RawPaymentRow => ({
  kind: "CLASS", amount: "1000.00", by: 2026, bm: 11, cm: null, cancelled: false, cancel_reason: null, tref: `R${o.id}`, ref_min: o.id,
  d: "2026-11-02", t: "10:00", student: "Nimal Perera", card: "C-1", has_uid: false, cname: "Physics A/L", glabel: null, slabel: null, ctlabel: null, tname: null,
  tier: "Full", tcode: "FULL", taken_by: "Staff One", ...o,
});

describe("payment details: pure shaping", () => {
  test("money() groups thousands and keeps two decimals", () => {
    assert.equal(money(123456789), "1,234,567.89");
    assert.equal(money(5), "0.05");
    assert.equal(money(0), "0.00");
    assert.equal(money(-150000), "-1,500.00");
  });

  test("day labels read like the reference report", () => {
    assert.equal(dayLong("2026-11-01"), "Sunday 1 November 2026");
    assert.equal(dayShort("2026-11-01"), "01 Nov");
  });

  test("a receipt is the transaction: the number is the LOWEST id, rows share a group, a legacy row stands alone", () => {
    const d = shapePaymentDetails(
      [row({ id: 7, tref: "T", ref_min: 5 }), row({ id: 5, tref: "T", ref_min: 5, amount: "500.00" }), row({ id: 9, tref: null, ref_min: null }), row({ id: 10, tref: null, ref_min: null })],
      "2026-11-02", "2026-11-02",
    );
    assert.deepEqual(d.recs.map((r) => r.receipt), ["XN-5", "XN-5", "XN-9", "XN-10"]);
    assert.equal(d.grand.receipts, 3, "two legacy rows are two receipts, never one");
    assert.equal(d.grand.rows, 4);
    assert.equal(d.grand.total, 100000 + 50000 + 100000 + 100000);
  });

  test("a cancelled row is listed and counted only as cancelled", () => {
    const d = shapePaymentDetails([row({ id: 1 }), row({ id: 2, cancelled: true, cancel_reason: "wrong student", amount: "2500.00" })], "2026-11-02", "2026-11-02");
    assert.equal(d.grand.total, 100000);
    assert.equal(d.grand.rows, 1);
    assert.equal(d.grand.canc, 1);
    assert.equal(d.grand.cancAmt, 250000);
    assert.equal(d.recs.length, 2);
    assert.equal(d.tiers.reduce((s, t) => s + t.n, 0), 1, "tier table has no cancelled row");
  });

  test("Half and No-charge months: labelled, counted as payments, NULL mode is a full-fee payer", () => {
    const d = shapePaymentDetails(
      [row({ id: 1 }), row({ id: 2, cm: "HALF", amount: "500.00" }), row({ id: 3, cm: "NO_CHARGE", amount: "0.00" })],
      "2026-11-02", "2026-11-02",
    );
    assert.deepEqual(d.tiers.map((t) => t.label), ["Full", "Full (half month)", "Full (no charge)"]);
    assert.equal(d.grand.total, 150000);
    assert.equal(tierKey({ tier: "Full", mode: null }), "Full");
    const csv = paymentDetailsCsv(d.recs);
    assert.ok(csv.includes('"half month"') && csv.includes('"no charge"'));
  });

  test("the card UID value never appears; a student with only a UID reads 'UID card'", () => {
    const d = shapePaymentDetails([row({ id: 1, card: null, has_uid: true }), row({ id: 2, card: null, has_uid: false }), row({ id: 3 })], "2026-11-02", "2026-11-02");
    assert.deepEqual(d.recs.map((r) => r.card), ["UID card", "—", "C-1"]);
    assert.ok(!JSON.stringify(d).includes("uid\":\""), "no uid field is carried");
  });

  test("admission and smart card rows have no month and no tier; a course falls back to its parts", () => {
    const d = shapePaymentDetails(
      [row({ id: 1, kind: "ADMISSION", by: null, bm: null, tier: null, tcode: null }), row({ id: 2, cname: " ", glabel: "A/L", slabel: "Maths", ctlabel: "Theory", tname: "Mr X" })],
      "2026-11-02", "2026-11-02",
    );
    assert.equal(d.recs[0].forWhat, "Admission");
    assert.equal(d.recs[0].month, "—");
    assert.equal(d.recs[0].tier, "—");
    assert.equal(d.recs[1].forWhat, "A/L Maths Theory (Mr X)");
    assert.equal(d.recs[1].month, "Nov 2026");
  });

  test("days with no payments are still listed, in order; the peak day is at least 1 cent", () => {
    const d = shapePaymentDetails([row({ id: 1, d: "2026-11-03" })], "2026-11-01", "2026-11-04");
    assert.deepEqual(d.days.map((x) => x.d), ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04"]);
    assert.equal(d.days[0].st.total, 0);
    assert.equal(d.maxDay, 100000);
    assert.equal(shapePaymentDetails([], "2026-11-01", "2026-11-01").maxDay, 1);
  });

  test("tier table is biggest amount first", () => {
    const d = shapePaymentDetails([row({ id: 1, tier: "Half", amount: "100.00" }), row({ id: 2, tier: "Full", amount: "900.00" }), row({ id: 3, tier: "Full", amount: "900.00" })], "2026-11-02", "2026-11-02");
    assert.deepEqual(d.tiers.map((t) => [t.label, t.n, t.c]), [["Full", 2, 180000], ["Half", 1, 10000]]);
  });

  test("statsOf splits class / admission / card and never lets cancelled money in", () => {
    const d = shapePaymentDetails(
      [row({ id: 1 }), row({ id: 2, kind: "ADMISSION", amount: "1300.00" }), row({ id: 3, kind: "SMART_CARD", amount: "500.00" }), row({ id: 4, cancelled: true })],
      "2026-11-02", "2026-11-02",
    );
    const s = statsOf(d.recs);
    assert.deepEqual([s.total, s.cls, s.adm, s.card], [280000, 100000, 130000, 50000]);
  });

  test("CSV: BOM, CRLF, the script's 13 columns, quotes doubled", () => {
    const csv = paymentDetailsCsv(shapePaymentDetails([row({ id: 1, student: 'A "B"' })], "2026-11-02", "2026-11-02").recs);
    assert.ok(csv.startsWith("﻿\"Date\",\"Time\",\"Receipt\",\"Card no\""));
    const lines = csv.split("\r\n");
    assert.equal(lines.length, 2);
    assert.equal(lines[0].split('","').length, 13);
    assert.ok(lines[1].includes('"A ""B"""'));
    assert.ok(lines[1].includes('"1000.00"'));
    assert.equal(csvFileName("2026-11-01", "2026-11-30"), "payments-2026-11-01_to_2026-11-30.csv");
  });
});

describe("payment details: the range rules", () => {
  const today = "2026-12-12";
  test("a month picks its first and last day, leap February included, December rolls the year", () => {
    assert.deepEqual(monthRange("2026-11"), { from: "2026-11-01", to: "2026-11-30" });
    assert.deepEqual(monthRange("2028-02"), { from: "2028-02-01", to: "2028-02-29" });
    assert.deepEqual(monthRange("2026-12"), { from: "2026-12-01", to: "2026-12-31" });
    for (const bad of ["2026-13", "2026-00", "1999-12", "2101-01", "junk", "", null, 5]) assert.equal(monthRange(bad), null, String(bad));
  });
  test("no parameters means this month so far", () => {
    assert.deepEqual(resolvePaymentRange({}, today), { ok: true, from: "2026-12-01", to: "2026-12-12", days: 12 });
  });
  test("junk is ignored, never an error", () => {
    assert.deepEqual(resolvePaymentRange({ month: "nope", from: "x", to: "y" }, today), { ok: true, from: "2026-12-01", to: "2026-12-12", days: 12 });
    assert.equal(resolvePaymentRange({ from: "2026-02-30", to: "2026-03-02" }, today).ok, true);
  });
  test("a reversed pair is swapped; one date alone is that one day", () => {
    assert.deepEqual(resolvePaymentRange({ from: "2026-11-10", to: "2026-11-05" }, today), { ok: true, from: "2026-11-05", to: "2026-11-10", days: 6 });
    assert.deepEqual(resolvePaymentRange({ from: "2026-11-10" }, today), { ok: true, from: "2026-11-10", to: "2026-11-10", days: 1 });
  });
  test("31 days is fine, 32 is refused with the days counted", () => {
    assert.equal(resolvePaymentRange({ from: "2026-10-01", to: "2026-10-31" }, today).ok, true);
    const r = resolvePaymentRange({ from: "2026-10-01", to: "2026-11-01" }, today);
    assert.equal(r.ok, false);
    assert.equal(r.days, 32);
    assert.equal(MAX_SCREEN_DAYS, 31);
  });
  test("the CSV limit is a whole year, 366 days", () => {
    assert.equal(resolvePaymentRange({ from: "2028-01-01", to: "2028-12-31" }, today, MAX_CSV_DAYS).ok, true);
    assert.equal(resolvePaymentRange({ from: "2026-01-01", to: "2027-01-02" }, today, MAX_CSV_DAYS).ok, false);
  });
  test("weekStart is Monday; allDays is inclusive", () => {
    assert.equal(weekStart("2026-12-12"), "2026-12-07"); // Saturday
    assert.equal(weekStart("2026-12-13"), "2026-12-07"); // Sunday
    assert.equal(weekStart("2026-12-07"), "2026-12-07");
    assert.deepEqual(allDays("2026-12-30", "2027-01-01"), ["2026-12-30", "2026-12-31", "2027-01-01"]);
  });
});
