import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, attend, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";

/*
 * Counter result panel (board 33): the server's facts, against a real database. Paid, not paid, free, never paid,
 * Half and No-charge months, a cancelled last payment skipped, two classes in one call, the server's own price,
 * permissions, and no write.
 */

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let a: typeof import("@/app/(app)/attendance/actions");
let physics: { id: number };
let chem: { id: number };
let student: number;

describe("class facts for the counter result panel", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-12-10T10:00:00Z"); // Thu 10 Dec 2026, 15:30 Colombo
    ({ db } = await import("@/lib/db"));
    a = await import("@/app/(app)/attendance/actions");
    w = await seedWorld(db);
    const t = await makeTeacher(db, "Mr Facts");
    physics = await makeCourse(db, w, { teacherId: t.id, fee: "2500", name: "Physics 2027" });
    chem = await makeCourse(db, w, { teacherId: t.id, fee: "2000", name: "Chemistry 2027" });
    const s = await makeStudent(db, { admissionPaid: true });
    student = s.id;
    // physics from 1 Nov (so Nov and Dec are all there is to owe); chemistry from 1 Oct, only October paid
    await enrol(db, { studentId: s.id, courseId: physics.id, tierId: w.tiers.FULL.id, since: "2026-11-01T06:00:00Z" });
    await enrol(db, { studentId: s.id, courseId: chem.id, tierId: w.tiers.HALF.id, since: "2026-10-01T06:00:00Z" });
    const pay = (courseId: number, at: string, o: { month: number; amount: string; cancelled?: boolean; mode?: "HALF" | "NO_CHARGE"; tier?: number }) =>
      db.payment.create({
        data: {
          kind: "CLASS", studentId: s.id, courseId, amount: o.amount, paidAt: new Date(at), takenById: w.staff.id,
          billingYear: 2026, billingMonth: o.month, feeTierId: o.tier ?? w.tiers.FULL.id, chargeMode: o.mode ?? null, cancelled: o.cancelled ?? false,
          ...(o.cancelled ? { cancelledById: w.admin.id, cancelledAt: new Date(at), cancelReason: "x" } : {}),
        },
      });
    // Physics: paid Nov (Wed 9 Dec 4:12 PM Colombo = 10:42Z) and Dec (Thu 10 Dec 1:00 PM = 07:30Z); a NEWER cancelled Dec row must be skipped
    await pay(physics.id, "2026-12-09T10:42:00Z", { month: 11, amount: "2500.00" });
    await pay(physics.id, "2026-12-10T07:30:00Z", { month: 12, amount: "2500.00" });
    await pay(physics.id, "2026-12-10T09:00:00Z", { month: 12, amount: "9999.00", cancelled: true });
    // Chemistry (Half tier): never paid for December; October was a Half month
    await pay(chem.id, "2026-11-02T06:00:00Z", { month: 10, amount: "1000.00", tier: w.tiers.HALF.id });
    for (const d of ["2026-11-26", "2026-12-03", "2026-12-10"]) await attend(db, { studentId: s.id, courseId: physics.id, date: d, markedById: w.staff.id });
    setSession("STAFF", w.staff.id);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("a paid class: PAID, the tier, the newest NON-cancelled payment, last attended before today, classes this month", async () => {
    const r = await a.loadClassFacts({ studentId: student, courseIds: [physics.id] });
    assert.equal(r.month, "DEC");
    const f = r.facts[0];
    assert.equal(f.status, "paid");
    assert.deepEqual(f.tier, { code: "FULL", label: "Full" });
    assert.deepEqual(f.lastPayment, { day: "Thu 10 Dec", time: "1:00 PM", forMonth: "Dec 2026", tier: "Full", amount: "2500.00", mode: null });
    assert.deepEqual(f.lastAttended, { day: "Thu 3 Dec" }, "today's mark is not 'last attended'");
    assert.equal(f.monthCount, 2, "3 and 10 December; 26 November is last month");
    assert.equal(f.amount, null, "nothing owed: no amount");
  });

  test("not paid: NOT PAID with the months owed and the server's own price; Half tier by name; a Half month is labelled", async () => {
    const r = await a.loadClassFacts({ studentId: student, courseIds: [chem.id], withAmount: true });
    const f = r.facts[0];
    assert.equal(f.status, "owes");
    assert.equal(f.tier?.label, "Half");
    assert.equal(f.owed, "Nov 2026, Dec 2026");
    assert.equal(f.amount, "1000.00", "Course.defaultFee 2000 x tier 0.5: the payment screen's own number");
    assert.equal(f.lastPayment?.forMonth, "Oct 2026");
    assert.equal(f.lastAttended, null);
    assert.equal(f.monthCount, 0);
  });

  test("the price is only fetched when asked for and only for an owed class", async () => {
    assert.equal((await a.loadClassFacts({ studentId: student, courseIds: [chem.id] })).facts[0].amount, null);
    assert.equal((await a.loadClassFacts({ studentId: student, courseIds: [physics.id], withAmount: true })).facts[0].amount, null);
  });

  test("two classes in one call, each with its own status; never paid reads as no payment", async () => {
    const r = await a.loadClassFacts({ studentId: student, courseIds: [physics.id, chem.id] });
    assert.deepEqual(r.facts.map((f) => [f.courseId, f.status]), [[physics.id, "paid"], [chem.id, "owes"]]);
    const other = await makeStudent(db, { admissionPaid: true });
    await enrol(db, { studentId: other.id, courseId: physics.id, tierId: w.tiers.FULL.id, since: "2026-11-01T06:00:00Z" });
    const n = (await a.loadClassFacts({ studentId: other.id, courseIds: [physics.id] })).facts[0];
    assert.equal(n.lastPayment, null);
    assert.equal(n.lastAttended, null);
    assert.equal(n.status, "owes");
  });

  test("free tier reads FREE and never owes; a No-charge month is shown as such", async () => {
    const f = await makeStudent(db, { admissionPaid: true });
    await enrol(db, { studentId: f.id, courseId: physics.id, tierId: w.tiers.FREE.id, since: "2026-08-01T06:00:00Z" });
    const r = (await a.loadClassFacts({ studentId: f.id, courseIds: [physics.id], withAmount: true })).facts[0];
    assert.equal(r.status, "free");
    assert.equal(r.amount, null);
    const g = await makeStudent(db, { admissionPaid: true });
    await enrol(db, { studentId: g.id, courseId: chem.id, tierId: w.tiers.FULL.id, since: "2026-12-01T06:00:00Z" });
    await db.payment.create({
      data: { kind: "CLASS", studentId: g.id, courseId: chem.id, amount: "0.00", paidAt: new Date("2026-12-04T06:00:00Z"), takenById: w.staff.id, billingYear: 2026, billingMonth: 12, feeTierId: w.tiers.FULL.id, chargeMode: "NO_CHARGE" },
    });
    const n = (await a.loadClassFacts({ studentId: g.id, courseIds: [chem.id] })).facts[0];
    assert.equal(n.status, "paid", "a No-charge month is settled");
    assert.equal(n.lastPayment?.mode, "NO_CHARGE");
  });

  test("permissions: TEACHER and signed-out callers are refused; junk input is refused; nothing is written", async () => {
    const counts = async () => [await db.payment.count(), await db.attendance.count()];
    const before = await counts();
    for (const role of [null, "TEACHER"] as const) {
      setSession(role, "x");
      await assert.rejects(() => a.loadClassFacts({ studentId: student, courseIds: [physics.id] }), /Not authorised/);
    }
    setSession("ADMIN", w.admin.id);
    await a.loadClassFacts({ studentId: student, courseIds: [physics.id, chem.id], withAmount: true });
    await assert.rejects(() => a.loadClassFacts({ studentId: student, courseIds: [] }));
    await assert.rejects(() => a.loadClassFacts({ studentId: -1, courseIds: [1] }));
    assert.deepEqual(await counts(), before);
    setSession("STAFF", w.staff.id);
  });
});
