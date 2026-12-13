import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";

/*
 * Reports > Payment details against a real database.
 * The ORACLE is the one-off report script's own SQL, copied unchanged (no paidAt window, the UID selected): the app's
 * read must give the same rows, in the same order, with the same receipt numbers, so its totals are the script's totals.
 */

const SCRIPT_SQL = `with refs as (select "transactionRef" r, min(id) m from "Payment" where "transactionRef" is not null group by 1)
     select p.id, p.kind::text kind, p.amount::text amount, p."billingYear" by, p."billingMonth" bm, p."chargeMode"::text cm,
            p.cancelled, p."cancelReason" cancel_reason, p."transactionRef" tref, refs.m ref_min,
            to_char(((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), 'YYYY-MM-DD') d, to_char(((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), 'HH24:MI') t,
            s.name student, s."cardNumber" card, s."cardUid" uid,
            c.name cname, g.label glabel, sb.label slabel, ct.label ctlabel, te.name tname,
            ft.label tier, ft.code tcode,
            coalesce(sf.name, u.username) taken_by
       from "Payment" p
       join "Student" s on s.id = p."studentId"
       left join "Course" c on c.id = p."courseId"
       left join "Grade" g on g.id = c."gradeId"
       left join "Subject" sb on sb.id = c."subjectId"
       left join "ClassType" ct on ct.id = c."classTypeId"
       left join "Teacher" te on te.id = c."teacherId"
       left join "FeeTier" ft on ft.id = p."feeTierId"
       left join "User" u on u.id = p."takenById"
       left join "Staff" sf on sf.id = u."staffId"
       left join refs on refs.r = p."transactionRef"
      where to_char(((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), 'YYYY-MM-DD') between $1 and $2
      order by ((p."paidAt" at time zone 'UTC') at time zone 'Asia/Colombo'), p.id`;

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let q: typeof import("@/lib/payment-details-query");
let pd: typeof import("@/lib/payment-details");
type RawPaymentRow = import("@/lib/payment-details").RawPaymentRow;
let course: { id: number };

const FROM = "2026-10-08";
const TO = "2026-10-16";

describe("payment details against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-10-20T06:00:00Z");
    ({ db } = await import("@/lib/db"));
    q = await import("@/lib/payment-details-query");
    pd = await import("@/lib/payment-details");
    w = await seedWorld(db, { admissionFee: "1300", smartCardFee: "500" });
    const t = await makeTeacher(db, "Mr Details");
    course = await makeCourse(db, w, { teacherId: t.id, fee: "2500", name: "Details One" });
    await db.staff.create({ data: { name: "සදුන් Staff" } }).then((s) => db.user.update({ where: { id: w.staff.id }, data: { staffId: s.id } }));

    let ref = 0;
    const row = async (at: string, o: { kind?: "CLASS" | "ADMISSION" | "SMART_CARD"; amount: string; ref?: string | null; cancelled?: boolean; mode?: "HALF" | "NO_CHARGE"; uidOnly?: boolean }) => {
      const s = await makeStudent(db, { admissionPaid: true });
      if (o.uidOnly) await db.student.update({ where: { id: s.id }, data: { cardNumber: null, cardUid: "04AABBCCDD" } });
      await enrol(db, { studentId: s.id, courseId: course.id, tierId: w.tiers.FULL.id, since: "2026-08-05T06:00:00Z" });
      const kind = o.kind ?? "CLASS";
      await db.payment.create({
        data: {
          kind, studentId: s.id, amount: o.amount, paidAt: new Date(at), takenById: w.staff.id,
          courseId: kind === "CLASS" ? course.id : null, billingYear: kind === "CLASS" ? 2026 : null, billingMonth: kind === "CLASS" ? 10 : null,
          feeTierId: kind === "CLASS" ? w.tiers.FULL.id : null, chargeMode: o.mode ?? null,
          transactionRef: o.ref === undefined ? `R-${++ref}` : o.ref,
          cancelled: o.cancelled ?? false,
          ...(o.cancelled ? { cancelledById: w.admin.id, cancelledAt: new Date(at), cancelReason: "wrong student" } : {}),
        },
      });
    };
    // one receipt of two rows; the OTHER row is on the day before the window (same checkout kept open past midnight is unrealistic, but
    // the receipt number must still be the lowest id of the transaction)
    await row("2026-10-07T10:00:00Z", { amount: "100.00", ref: "STRADDLE" });
    await row("2026-10-08T04:00:00Z", { amount: "2500.00", ref: "STRADDLE" });
    await row("2026-10-08T04:05:00Z", { amount: "1250.00", mode: "HALF" });
    await row("2026-10-08T04:06:00Z", { amount: "0.00", mode: "NO_CHARGE" });
    await row("2026-10-09T05:00:00Z", { kind: "ADMISSION", amount: "1300.00" });
    await row("2026-10-09T05:00:00Z", { kind: "SMART_CARD", amount: "500.00", uidOnly: true });
    await row("2026-10-09T07:00:00Z", { amount: "2500.00", cancelled: true });
    // the Colombo midnight edge
    await row("2026-10-10T18:29:59Z", { amount: "100.10" });
    await row("2026-10-10T18:30:00Z", { amount: "200.20" });
    // legacy rows with no transaction ref
    await row("2026-10-12T04:00:00Z", { amount: "700.00", ref: null });
    await row("2026-10-12T04:30:00Z", { amount: "800.00", ref: null });
    // the last day's end and the day after the window
    await row("2026-10-16T18:29:59Z", { amount: "321.09" });
    await row("2026-10-16T18:30:00Z", { amount: "999.99" });
    unfreezeClock();
  });
  after(async () => {
    await db.$disconnect();
    await handle.drop();
  });

  test("the rows equal the script's own SQL, row for row (after the UID is turned into a yes/no)", async () => {
    const mine = await q.loadPaymentDetails(FROM, TO);
    const oracle = (await db.$queryRawUnsafe<Record<string, unknown>[]>(SCRIPT_SQL, FROM, TO)).map((r) => pd.toRec({ ...(r as unknown as RawPaymentRow), has_uid: !!r.uid }));
    assert.equal(oracle.length, 11);
    assert.deepEqual(mine.recs, oracle);
    // and the per-day figures equal the script's, computed straight from the oracle rows
    for (const d of mine.days) {
      const own = oracle.filter((r) => r.d === d.d && !r.cancelled);
      assert.equal(d.st.total, own.reduce((s, r) => s + r.cents, 0), d.d);
      assert.equal(d.st.rows, own.length, d.d);
    }
  });

  test("the receipt number is the LOWEST id of the transaction, even when that row is outside the range", async () => {
    const mine = await q.loadPaymentDetails(FROM, TO);
    const straddle = await db.payment.findMany({ where: { transactionRef: "STRADDLE" }, orderBy: { id: "asc" } });
    const inRange = mine.recs.find((r) => r.id === straddle[1].id)!;
    assert.equal(inRange.receipt, "XN-" + straddle[0].id);
  });

  test("the Colombo day edge: 23:59:59 stays, 00:00:00 is the next day, both ends of the range", async () => {
    const one = await q.loadPaymentDetails("2026-10-10", "2026-10-10");
    assert.deepEqual(one.recs.map((r) => [r.t, r.cents]), [["23:59", 10010]]);
    const next = await q.loadPaymentDetails("2026-10-11", "2026-10-11");
    assert.deepEqual(next.recs.map((r) => [r.t, r.cents]), [["00:00", 20020]]);
    const last = await q.loadPaymentDetails("2026-10-16", "2026-10-16");
    assert.deepEqual(last.recs.map((r) => r.cents), [32109]);
  });

  test("a day with nothing is empty, a one-day range works, legacy null-ref rows are two receipts", async () => {
    const empty = await q.loadPaymentDetails("2026-10-13", "2026-10-13");
    assert.equal(empty.recs.length, 0);
    assert.equal(empty.grand.total, 0);
    const legacy = await q.loadPaymentDetails("2026-10-12", "2026-10-12");
    assert.equal(legacy.grand.receipts, 2);
    assert.equal(new Set(legacy.recs.map((r) => r.receipt)).size, 2);
  });

  test("Half, No-charge, admission, card and the cancelled row are all there and counted the script's way", async () => {
    const d = await q.loadPaymentDetails("2026-10-08", "2026-10-09");
    assert.equal(d.grand.canc, 1);
    assert.equal(d.grand.cancAmt, 250000);
    assert.equal(d.grand.adm, 130000);
    assert.equal(d.grand.card, 50000);
    assert.ok(d.tiers.some((t) => t.label === "Full (half month)" && t.c === 125000));
    assert.ok(d.tiers.some((t) => t.label === "Full (no charge)" && t.c === 0));
    assert.equal(d.grand.total, d.grand.cls + d.grand.adm + d.grand.card);
  });

  test("the card UID value is nowhere in the result, only the words UID card", async () => {
    const d = await q.loadPaymentDetails(FROM, TO);
    assert.ok(!JSON.stringify(d).includes("04AABBCCDD"));
    assert.ok(!pd.paymentDetailsCsv(d.recs).includes("04AABBCCDD"));
    assert.ok(d.recs.some((r) => r.card === "UID card"));
  });

  test("a Sinhala staff name goes through the read and the CSV unchanged", async () => {
    const d = await q.loadPaymentDetails(FROM, TO);
    assert.ok(d.recs.every((r) => r.takenBy === "සදුන් Staff"));
    assert.ok(pd.paymentDetailsCsv(d.recs).includes("සදුන් Staff"));
  });

  test("reading writes nothing: payment, receipt and student counts are the same afterwards", async () => {
    const before = [await db.payment.count(), await db.student.count()];
    await q.loadPaymentDetails(FROM, TO);
    assert.deepEqual([await db.payment.count(), await db.student.count()], before);
  });
});
