import { dbSkip, enrol, freezeClock, makeCourse, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, beforeEach, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import { renderToStaticMarkup } from "react-dom/server";
import type { PrismaClient } from "@prisma/client";

/*
 * Job 4 (and fixes job 1 of 12 Dec 2026: the page lists the DAY, not "the last 10"): the
 * /payment-new/receipts page, rendered for real against a real database. Refusals are
 * asserted by CONTENT (AGENTS rule 30): a refused role gets the not-found screen and none of the
 * receipts. The page is open to ADMIN + STAFF (since the menu switch) through the one PAYMENT_NEW_ROLES
 * constant; the last test of this group shows the page follows it.
 */

const BASE = Date.parse("2026-11-10T04:00:00Z");
const SINCE = "2026-05-05T06:00:00Z";

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let Page: typeof import("@/app/(app)/payment-new/receipts/page").default;
let access: typeof import("@/app/(app)/payment-new/access");
let pay: typeof import("@/app/(app)/payment/actions");
let lookup: typeof import("@/lib/receipt-lookup");
let showMore: typeof import("@/app/(app)/payment-new/receipts/actions");
let course: { id: number };

const html = async (q?: string) =>
  renderToStaticMarkup(await Page({ searchParams: Promise.resolve(q === undefined ? {} : { q }) }));

describe("the /payment-new/receipts page against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(new Date(BASE).toISOString());
    ({ db } = await import("@/lib/db"));
    ({ default: Page } = await import("@/app/(app)/payment-new/receipts/page"));
    access = await import("@/app/(app)/payment-new/access");
    pay = await import("@/app/(app)/payment/actions");
    lookup = await import("@/lib/receipt-lookup");
    showMore = await import("@/app/(app)/payment-new/receipts/actions");
    w = await seedWorld(db, { admissionFee: "1300", smartCardFee: "500" });
    course = await makeCourse(db, w, { teacherId: (await makeTeacher(db)).id, fee: "2500", name: "PageCourse" });
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });
  beforeEach(async () => {
    await db.payment.deleteMany({});
    await db.enrollment.deleteMany({});
    await db.student.deleteMany({});
    setSession("ADMIN", w.admin.id);
  });

  let minute = 0;
  let k = 0;
  async function student(name: string, card: string) {
    const s = await db.student.create({ data: { name, cardNumber: card, cardUid: `UIDP${++k}${Math.random().toString(16).slice(2, 8)}`.toUpperCase() } });
    await enrol(db, { studentId: s.id, courseId: course.id, tierId: w.tiers.FULL.id, since: SINCE });
    return s;
  }
  async function pays(studentId: number, month: number, o: { admission?: boolean; mode?: "NO_CHARGE" | "HALF" } = {}) {
    freezeClock(new Date(BASE + ++minute * 60_000).toISOString());
    setSession("ADMIN", w.admin.id);
    const res = await pay.takePayment({
      studentId, admission: o.admission ?? false, smartCard: false, comboDecisions: [],
      classMonths: [{ courseId: course.id, year: 2026, month, mode: o.mode }],
    });
    assert.equal(res.ok, true, JSON.stringify(res));
    return (res as Extract<typeof res, { ok: true }>).receipt;
  }
  /** `n` single-line receipts written directly, one minute apart (volume, not rules). */
  async function many(studentId: number, n: number) {
    for (let i = 0; i < n; i++) {
      await db.payment.create({ data: { kind: "CLASS", studentId, courseId: course.id, billingYear: 2018 + Math.floor(i / 12), billingMonth: (i % 12) + 1, amount: "100.00", takenById: w.admin.id, paidAt: new Date(BASE + (500 + i) * 60_000), transactionRef: randomUUID() } });
    }
  }
  const count = (text: string, re: RegExp) => (text.match(re) ?? []).length;

  // ---- who may open it ------------------------------------------------------------------------------

  test("TEACHER and a signed-out visitor get the not-found screen and NONE of the receipts (asserted by content)", async () => {
    const s = await student("Secret Kid", "SEC-0001");
    await pays(s.id, 11);
    for (const role of ["TEACHER", null] as const) {
      setSession(role, "x");
      let content = "";
      await assert.rejects(async () => { content = await html(); }, { message: "NEXT_NOT_FOUND" }, String(role));
      assert.equal(content, "");
      await assert.rejects(() => Page({ searchParams: Promise.resolve({ q: "secret" }) }), { message: "NEXT_NOT_FOUND" }, `${role} with a search`);
    }
  });

  test("ADMIN and STAFF get the page with the receipts", async () => {
    const s = await student("Open Kid", "OPN-0001");
    const r = await pays(s.id, 11);
    for (const [role, id] of [["ADMIN", w.admin.id], ["STAFF", w.staff.id]] as const) {
      setSession(role, id);
      const out = await html();
      assert.ok(out.includes(r.reference), role);
      assert.ok(out.includes("OPN-0001") && out.includes("Open Kid"), role);
    }
    setSession("ADMIN", w.admin.id);
  });

  test("the page follows the one constant: with STAFF removed from PAYMENT_NEW_ROLES, STAFF gets the not-found screen again (the one-line revert of the menu switch)", async () => {
    const s = await student("Switch Kid", "SWI-0001");
    await pays(s.id, 11);
    const original = [...access.PAYMENT_NEW_ROLES];
    try {
      access.PAYMENT_NEW_ROLES.splice(access.PAYMENT_NEW_ROLES.indexOf("STAFF"), 1);
      setSession("STAFF", w.staff.id);
      let content = "";
      await assert.rejects(async () => { content = await html(); }, { message: "NEXT_NOT_FOUND" });
      assert.equal(content, "");
      setSession("ADMIN", w.admin.id);
      assert.ok((await html()).includes("Switch Kid"));
    } finally {
      access.PAYMENT_NEW_ROLES.splice(0, access.PAYMENT_NEW_ROLES.length, ...original);
    }
    setSession("STAFF", w.staff.id);
    assert.ok((await html()).includes("Switch Kid")); // restored
  });

  // ---- what it shows -------------------------------------------------------------------------------

  test("the list: header, back to Start, search field, caption, a row per receipt with Reprint — and no Cancel", async () => {
    const a = await student("Nimal Perera", "0186-0001-2000");
    const b = await student("Heshan Silva", "0186-0002-2000");
    const r1 = await pays(a.id, 11);
    const r2 = await pays(b.id, 10, { admission: true }); // two lines
    setSession("ADMIN", w.admin.id);
    const out = await html();
    assert.ok(out.includes("Receipts"));
    assert.match(out, /<a [^>]*href="\/payment-new"[^>]*aria-label="Back to Start"|<a [^>]*aria-label="Back to Start"[^>]*href="\/payment-new"/);
    assert.match(out, /<form [^>]*action="\/payment-new\/receipts"/);
    assert.match(out, /<input [^>]*name="q"/);
    assert.ok(out.includes("Name, card number or receipt no."));
    assert.ok(out.includes(">Today<") && out.includes("Newest first"));
    assert.ok(!out.includes("Last 10 receipts"));
    assert.ok(out.indexOf(r2.reference) < out.indexOf(r1.reference), "newest first");
    assert.equal(count(out, /Reprint/g), 2);
    assert.ok(out.includes("2 lines") && !out.includes("1 lines"));
    assert.ok(out.includes("3800.00") && out.includes("2500.00"));
    assert.match(out, />9:\d\d AM · taken by /, "today's list shows the Colombo time (the heading already says Today)");
    assert.ok(!/Cancel receipt|Cancel<|>Cancel</.test(out), "Cancel stays on the admin's Receipts page");
    assert.ok(!out.includes("Show more"), "two receipts fit on one page");
  });

  test("a cancelled receipt carries a red Cancelled chip (icon + word) and can still be reprinted; a no-charge receipt says No charge with 0.00", async () => {
    const s = await student("Chip Kid", "CHP-0001");
    const r1 = await pays(s.id, 11, { admission: true });
    const r2 = await pays(s.id, 10, { mode: "NO_CHARGE" });
    setSession("ADMIN", w.admin.id);
    const f = new FormData();
    f.set("key", `ref:${(await db.payment.findFirstOrThrow({ where: { studentId: s.id, kind: "ADMISSION" } })).transactionRef}`);
    f.set("reason", "wrong card");
    assert.deepEqual(await (await import("@/app/(app)/receipts/actions")).cancelTransaction({ ok: false }, f), { ok: true });
    const out = await html();
    assert.ok(out.includes(r1.reference) && out.includes(r2.reference));
    assert.equal(count(out, />Cancelled</g), 1, "one cancelled receipt, one chip");
    assert.match(out, /Cancelled<\/span>/);
    assert.match(out, /No charge<\/span>/);
    assert.ok(out.includes("0.00"));
    assert.equal(count(out, /Reprint/g), 2, "the cancelled one has Reprint too");
    assert.ok(out.includes("<svg"), "the chips carry an icon as well as the word");
  });

  test("an older receipt shows its date as '8 Nov 2026' (never 2026-11-08), taken by whom, at the Colombo time", async () => {
    const s = await student("Old Kid", "OLD-0001");
    const row = await db.payment.create({ data: { kind: "CLASS", studentId: s.id, courseId: course.id, billingYear: 2026, billingMonth: 8, amount: "2500.00", takenById: w.staff.id, paidAt: new Date("2026-11-08T10:15:00Z"), transactionRef: null } });
    const out = await html();
    assert.ok(out.includes(`XN-${row.id}`));
    // nothing was taken today (10 Nov), so the page falls back to the latest day, and says so
    assert.ok(out.includes("Sun 8 Nov 2026 — no payments today"));
    assert.match(out, />3:45 PM · taken by /);
    assert.ok(out.includes(w.staff.username));
    assert.ok(!/\d{4}-\d{2}-\d{2}/.test(out), "no raw ISO date on the page");
    // and a search for it (the search shows the date with the time) still finds it
    const found = await html("Old Kid");
    assert.match(found, /8 Nov 2026 3:45 PM · taken by /);
  });

  test("a day of exactly 30 receipts is one page with no Show more; the 31st receipt brings the button, and the 30 newest are the ones shown", async () => {
    const s = await student("Many Kid", "MNY-0001");
    await many(s.id, 30);
    const full = await html();
    assert.equal(count(full, /Reprint/g), 30);
    assert.ok(!full.includes("Show more"));
    await many(s.id, 1); // the newest of 31 is the last one written
    const out = await html();
    assert.equal(count(out, /Reprint/g), 30);
    assert.ok(out.includes("Show more"));
    assert.ok(out.includes("Older days: type a name"));
  });

  test("no receipts yet", async () => {
    const out = await html();
    assert.ok(out.includes("No receipts yet."));
    assert.equal(count(out, /Reprint/g), 0);
  });

  // ---- searching -----------------------------------------------------------------------------------

  test("a search: the results replace the list, the field keeps the query, Clear goes back, and the count is stated", async () => {
    const a = await student("Nimal Perera", "0186-0001-2000");
    const b = await student("Heshan Silva", "0186-0002-2000");
    await pays(a.id, 11);
    await pays(b.id, 10);
    await pays(a.id, 10);
    const out = await html("nimal");
    assert.ok(out.includes("2 receipts found"));
    assert.ok(!out.includes("Last 10 receipts"));
    assert.ok(out.includes("Nimal Perera") && !out.includes("Heshan Silva"));
    assert.match(out, /<input [^>]*value="nimal"/);
    assert.match(out, /aria-label="Clear the search"/);
    assert.match(out, /href="\/payment-new\/receipts"[^>]*aria-label="Clear the search"|aria-label="Clear the search"[^>]*href="\/payment-new\/receipts"/);
    assert.ok(!(await html()).includes("Clear the search"), "no clear button while the field is empty");
  });

  test("a search by receipt number finds it; a middle row's number finds nothing and says so", async () => {
    const s = await student("Number Kid", "NUM-0001");
    const r = await pays(s.id, 11, { admission: true }); // two rows
    const ids = (await db.payment.findMany({ where: { studentId: s.id }, orderBy: { id: "asc" } })).map((x) => x.id);
    for (const q of [r.reference, r.reference.toLowerCase(), String(ids[0])]) {
      const out = await html(q);
      assert.ok(out.includes(r.reference) && out.includes("1 receipt found"), q);
    }
    const middle = await html(`XN-${ids[1]}`);
    assert.ok(middle.includes("No receipts found") && !middle.includes("Reprint"));
  });

  test("no result, and a query that is too short, each say so in plain words", async () => {
    const s = await student("Plain Kid", "PLN-0001");
    await pays(s.id, 11);
    const none = await html("zzzz-nobody");
    assert.ok(none.includes("No receipts found") && none.includes("0 receipts found"));
    const short = await html("p");
    assert.ok(short.includes("Type at least 2 letters of a name or card number, or a receipt number such as XN-1493."));
    assert.ok(!short.includes("Reprint"));
  });

  test("a search with more than 20 matches shows 20 and the footer to narrow it", async () => {
    const s = await student("Capped Kid", "CAP-0001");
    await many(s.id, 21);
    const out = await html("capped");
    assert.equal(count(out, /Reprint/g), 20);
    assert.ok(out.includes("20 receipts found"));
    assert.ok(out.includes("Showing the latest 20. Type more of the name or number to narrow it down."));
  });

  test("the query is taken as text: markup in it is escaped, and an absurd length is cut", async () => {
    const out = await html(`<script>alert(1)</script>${"x".repeat(300)}`);
    assert.ok(!out.includes("<script>alert(1)"));
    assert.ok(out.includes("&lt;script&gt;"));
    const value = /value="([^"]*)"/.exec(out)?.[1] ?? "";
    assert.ok(value.length <= 140, `value length ${value.length}`);
  });
  // ---- the day list (fixes job 1, 12 Dec 2026) -----------------------------------------------------

  /** One receipt of a single line, written directly at an exact instant (volume and boundaries). */
  async function at(studentId: number, iso: string, o: { ref?: string | null; month?: number; amount?: string; cancelled?: boolean } = {}) {
    return db.payment.create({
      data: {
        kind: "CLASS", studentId, courseId: course.id, billingYear: 2026, billingMonth: o.month ?? 1, amount: o.amount ?? "100.00",
        takenById: w.admin.id, paidAt: new Date(iso), transactionRef: o.ref === undefined ? randomUUID() : o.ref,
        ...(o.cancelled ? { cancelled: true, cancelledAt: new Date(iso), cancelledById: w.admin.id, cancelReason: "test" } : {}),
      },
    });
  }
  const iso = (minutesAfterBase: number) => new Date(BASE + minutesAfterBase * 60_000).toISOString();
  const shows = (out: string, id: number) => out.includes(`>XN-${id}<`);
  const TODAY = "2026-11-10";

  test("a busy day: 30 tiles and Show more; the action gives the other 15, newest first, none twice", async () => {
    const s = await student("Busy Kid", "BSY-0001");
    const rows = [];
    for (let i = 0; i < 45; i++) rows.push(await at(s.id, iso(100 + i), { month: (i % 12) + 1 }));
    const out = await html();
    assert.equal(count(out, /Reprint/g), 30);
    assert.ok(out.includes("Show more"));
    for (const r of rows.slice(15)) assert.ok(shows(out, r.id), `page 1 has ${r.id}`);
    for (const r of rows.slice(0, 15)) assert.ok(!shows(out, r.id), `page 1 does not have ${r.id}`);
    assert.ok(out.indexOf(`>XN-${rows[44].id}<`) < out.indexOf(`>XN-${rows[43].id}<`), "newest first");

    const first = await lookup.receiptsForDay(TODAY);
    assert.equal(first.receipts.length, 30);
    assert.ok(first.next);
    const more = await showMore.moreReceipts(TODAY, first.next!);
    assert.ok(more.ok);
    if (!more.ok) return;
    assert.deepEqual(more.receipts.map((r) => r.paymentIds[0]), rows.slice(0, 15).reverse().map((r) => r.id), "the 15 older ones, newest first");
    assert.equal(more.next, null, "the day is complete");
    const all = [...first.receipts, ...more.receipts].map((r) => r.key);
    assert.equal(new Set(all).size, 45);
  });

  test("nothing today: the latest day that has any, named in the heading; with something today the heading is just Today", async () => {
    const s = await student("Latest Kid", "LAT-0001");
    const a = await at(s.id, "2026-11-08T05:00:00Z"); // 10:30 AM, Sunday
    const b = await at(s.id, "2026-11-08T08:00:00Z"); // 1:30 PM
    const older = await at(s.id, "2026-11-05T08:00:00Z");
    const out = await html();
    assert.ok(out.includes("Sun 8 Nov 2026 — no payments today"));
    assert.ok(shows(out, a.id) && shows(out, b.id) && !shows(out, older.id), "only the latest day");
    assert.ok(out.indexOf(`>XN-${b.id}<`) < out.indexOf(`>XN-${a.id}<`));
    const t = await at(s.id, iso(60));
    const now = await html();
    assert.ok(now.includes(">Today<") && !now.includes("no payments today"));
    assert.ok(shows(now, t.id) && !shows(now, a.id), "today's list is today only");
  });

  test("Colombo midnight: 23:50 belongs to the day before, 00:10 and exactly 00:00 to the next day; 23:59:59.999 is still today", async () => {
    const s = await student("Midnight Kid", "MID-0001");
    const before = await at(s.id, "2026-11-09T18:20:00.000Z"); // 9 Nov 23:50 in Colombo
    const justBefore = await at(s.id, "2026-11-09T18:29:59.999Z"); // 9 Nov 23:59:59.999
    const exact = await at(s.id, "2026-11-09T18:30:00.000Z"); // 10 Nov 00:00:00.000
    const after = await at(s.id, "2026-11-09T18:40:00.000Z"); // 10 Nov 00:10
    const lastToday = await at(s.id, "2026-11-10T18:29:59.999Z"); // 10 Nov 23:59:59.999
    const tomorrow = await at(s.id, "2026-11-10T18:30:00.000Z"); // 11 Nov 00:00
    const out = await html();
    for (const r of [exact, after, lastToday]) assert.ok(shows(out, r.id), `today has ${r.id}`);
    for (const r of [before, justBefore, tomorrow]) assert.ok(!shows(out, r.id), `today does not have ${r.id}`);
    assert.ok(out.includes(">Today<"));
    assert.match(out, />12:10 AM · taken by /, "00:10 reads 12:10 AM (Colombo), not the UTC time");
    // take today's away (and tomorrow's, which is "the latest day" otherwise): the page falls back to 9 Nov
    await db.payment.deleteMany({ where: { id: { in: [exact.id, after.id, lastToday.id, tomorrow.id] } } });
    const prev = await html();
    assert.ok(prev.includes("Mon 9 Nov 2026 — no payments today"));
    assert.ok(shows(prev, before.id) && shows(prev, justBefore.id));
    assert.match(prev, />11:50 PM · taken by /);
  });

  test("legacy rows with no transactionRef are one receipt each and never sweep up one another; a legacy cancelled row shows its chip", async () => {
    const a = await student("Legacy A", "LEG-0001");
    const b = await student("Legacy B", "LEG-0002");
    const l1 = await at(a.id, iso(200), { ref: null, month: 3 });
    const l2 = await at(b.id, iso(200), { ref: null, month: 4 }); // the very same instant
    const l3 = await at(a.id, iso(201), { ref: null, month: 5, cancelled: true });
    const out = await html();
    for (const r of [l1, l2, l3]) assert.ok(shows(out, r.id), `XN-${r.id}`);
    assert.equal(count(out, /Reprint/g), 3);
    assert.equal(count(out, /\d lines</g), 0, "each is a receipt of one line");
    assert.ok(out.includes("Mar 2026") && out.includes("Apr 2026") && out.includes("May 2026"));
    assert.equal(count(out, />Cancelled</g), 1);
    const tiles = (await lookup.receiptsForDay(TODAY)).receipts;
    assert.deepEqual(tiles.map((t) => t.key).sort(), [l1, l2, l3].map((r) => `pay:${r.id}`).sort());
  });

  test("a receipt of several lines is never cut by a page: whole on page 1 when it is the 30th, whole on page 2 when it is the 31st", async () => {
    const s = await student("Boundary Kid", "BND-0001");
    async function multi(minutes: number) {
      const ref = randomUUID();
      const rows = [];
      for (const month of [1, 2, 3]) rows.push(await at(s.id, iso(minutes), { ref, month }));
      return rows;
    }
    for (const position of [30, 31]) {
      await db.payment.deleteMany({});
      // 5 old singles, then the multi-line receipt at the chosen position from the top, then newer singles above it
      for (let i = 0; i < 5; i++) await at(s.id, iso(100 + i));
      const rows = await multi(150);
      for (let i = 0; i < position - 1; i++) await at(s.id, iso(160 + i));
      const first = await lookup.receiptsForDay(TODAY);
      const lineCounts = (r: typeof first) => r.receipts.map((t) => t.tiles.length);
      assert.equal(first.receipts.length, 30, `position ${position}`);
      const inFirst = first.receipts.find((t) => t.paymentIds.includes(rows[0].id));
      assert.ok(first.next);
      const second = await lookup.receiptsForDay(TODAY, first.next!);
      const inSecond = second.receipts.find((t) => t.paymentIds.includes(rows[0].id));
      if (position === 30) {
        assert.ok(inFirst && !inSecond, "page 1 only");
        assert.equal(inFirst!.tiles.length, 3, "all three lines");
        assert.equal(second.receipts.length, 5);
      } else {
        assert.ok(!inFirst && inSecond, "page 2 only");
        assert.equal(inSecond!.tiles.length, 3, "all three lines");
        assert.equal(second.receipts.length, 6);
        assert.equal(second.receipts[0].key, inSecond!.key, "it opens page 2");
      }
      assert.equal(second.next, null);
      assert.ok(lineCounts(first).filter((n) => n === 3).length <= 1);
      const keys = [...first.receipts, ...second.receipts].map((t) => t.key);
      assert.equal(new Set(keys).size, keys.length, "no receipt twice");
    }
  });

  test("the tile: card number first, the real tier name from the FeeTier table (25% too), Half month and No charge as chips, Admission and Smart card lines, at most 3 lines then '+N more'", async () => {
    const quarter = await db.feeTier.upsert({ where: { code: "QUARTER" }, update: {}, create: { code: "QUARTER", label: "25%", multiplier: "0.250" } });
    const q = await db.student.create({ data: { name: "Quarter Kid", cardNumber: "QTR-0001", cardUid: `UIDQ${Math.random().toString(16).slice(2, 8)}`.toUpperCase() } });
    await enrol(db, { studentId: q.id, courseId: course.id, tierId: quarter.id, since: SINCE });
    const h = await db.student.create({ data: { name: "Half Kid", cardNumber: "HLF-0001", cardUid: `UIDH${Math.random().toString(16).slice(2, 8)}`.toUpperCase() } });
    await enrol(db, { studentId: h.id, courseId: course.id, tierId: w.tiers.HALF.id, since: SINCE });
    const f = await student("Full Kid", "FUL-0001");
    const rq = await pays(q.id, 11);
    const rh = await pays(h.id, 11);
    const rhm = await pays(f.id, 11, { mode: "HALF" });
    const rnc = await pays(f.id, 10, { mode: "NO_CHARGE" });
    freezeClock(new Date(BASE + ++minute * 60_000).toISOString());
    setSession("ADMIN", w.admin.id);
    const big = await pay.takePayment({
      studentId: (await student("Big Kid", "BIG-0001")).id, admission: true, smartCard: true, comboDecisions: [],
      classMonths: [9, 10, 11].map((month) => ({ courseId: course.id, year: 2026, month })),
    });
    assert.equal(big.ok, true, JSON.stringify(big));
    const out = await html();

    assert.ok(out.includes("Nov 2026 · PageCourse · 25%"), "the 25% tier by its name in the table");
    assert.ok(out.includes("Nov 2026 · PageCourse · Half"));
    assert.match(out, /Nov 2026 · PageCourse · Full<\/span><span[^>]*>Half month<\/span>/, "a Half month is a chip with the words, and the student's own tier is still named");
    assert.match(out, /Oct 2026 · PageCourse · Full<\/span><span[^>]*>(?:<svg[^>]*>.*?<\/svg>)?No charge<\/span>/);
    for (const [ref, card] of [[rq.reference, "QTR-0001"], [rh.reference, "HLF-0001"], [rhm.reference, "FUL-0001"], [rnc.reference, "FUL-0001"]]) assert.ok(out.includes(ref) && out.includes(card));

    const TILE = '<li class="flex flex-col gap-2 rounded-2xl'; // a tile's own <li>; its lines are <li>s too
    const tile = out.split(TILE).find((x) => x.includes("BIG-0001"))!;
    assert.ok(tile.indexOf("BIG-0001") < tile.indexOf("Big Kid"), "card number before the name");
    assert.ok(tile.includes("5 lines"));
    assert.ok(tile.includes("+2 more"));
    assert.equal(count(tile, /Admission|Smart card|Nov 2026 ·|Oct 2026 ·|Sep 2026 ·/g), 3, "three lines are shown");
    const quarterTile = out.split(TILE).find((x) => x.includes("QTR-0001"))!;
    assert.ok(!quarterTile.includes("more"), "a one-line receipt has no +N more");
  });

  test("a search still finds old receipts, and shows their date; the day list does not", async () => {
    const s = await student("Ancient Kid", "ANC-0001");
    const old = await at(s.id, "2026-09-02T05:00:00Z");
    const fresh = await at(s.id, iso(300));
    const list = await html();
    assert.ok(shows(list, fresh.id) && !shows(list, old.id));
    for (const q of ["ancient", "ANC-0001", `XN-${old.id}`]) {
      const out = await html(q);
      assert.ok(shows(out, old.id), q);
    }
    assert.match(await html("ancient"), /2 Sep 2026 10:30 AM · taken by /);
  });

  test("Show more is its own endpoint with its own guard: TEACHER and a signed-out visitor are refused, STAFF and ADMIN are served, and a made-up day or cursor reads nothing", async () => {
    const s = await student("Guard Kid", "GRD-0001");
    for (let i = 0; i < 31; i++) await at(s.id, iso(100 + i));
    const first = await lookup.receiptsForDay(TODAY);
    assert.ok(first.next);
    for (const role of ["TEACHER", null] as const) {
      setSession(role, "x");
      await assert.rejects(() => showMore.moreReceipts(TODAY, first.next!), { message: "Not authorised" }, String(role));
    }
    for (const [role, id] of [["STAFF", w.staff.id], ["ADMIN", w.admin.id]] as const) {
      setSession(role, id);
      const res = await showMore.moreReceipts(TODAY, first.next!);
      assert.ok(res.ok && res.receipts.length === 1, role);
    }
    const bad: unknown[][] = [["2026-02-31", first.next], ["nope", first.next], ["1999-01-01", first.next], [TODAY, { paidAt: "yesterday", id: 5 }], [TODAY, { paidAt: first.next!.paidAt, id: -1 }], [TODAY, null], [TODAY, { paidAt: first.next!.paidAt, id: "5" }]];
    for (const [day, cursor] of bad) assert.deepEqual(await showMore.moreReceipts(day as string, cursor as never), { ok: false }, JSON.stringify([day, cursor]));
  });
});
