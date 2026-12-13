import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

/* What the new Student profile reads beyond loadStudentProfile, against real rows. Clock frozen at 15 Oct 2026 (Colombo). */

const NOW = "2026-10-15T06:00:00Z";
let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let mod: typeof import("@/lib/student-profile-extras");
let profile: typeof import("@/lib/student-profile");

describe("profile extras against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    mod = await import("@/lib/student-profile-extras");
    profile = await import("@/lib/student-profile");
    w = await seedWorld(db);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  const pay = (o: { studentId: number; courseId: number; month: number; ref: string | null; mode?: "HALF" | "NO_CHARGE"; cancelled?: boolean; reason?: string }) =>
    db.payment.create({
      data: {
        kind: "CLASS", studentId: o.studentId, courseId: o.courseId, billingYear: 2026, billingMonth: o.month, amount: "2500.00", feeTierId: w.tiers.FULL.id,
        takenById: w.admin.id, paidAt: new Date(NOW), transactionRef: o.ref, chargeMode: o.mode ?? null, cancelled: o.cancelled ?? false, cancelReason: o.reason ?? null,
      },
    });

  test("receipt number = the LOWEST payment id of the transaction, even when the screen's own list is cut", async () => {
    const t = await makeTeacher(db);
    const c = await makeCourse(db, w, { teacherId: t.id, fee: "2500" });
    const s = await makeStudent(db);
    await enrol(db, { studentId: s.id, courseId: c.id, tierId: w.tiers.FULL.id, since: "2026-06-01T06:00:00Z" });
    const a = await pay({ studentId: s.id, courseId: c.id, month: 8, ref: "T-1" });
    const b = await pay({ studentId: s.id, courseId: c.id, month: 9, ref: "T-1" });
    const lone = await pay({ studentId: s.id, courseId: c.id, month: 10, ref: null });
    const x = await mod.loadProfileExtras(s.id);
    assert.equal(x.payments[a.id].ref, `XN-${a.id}`);
    assert.equal(x.payments[b.id].ref, `XN-${a.id}`, "a middle row of a transaction shows the transaction's number");
    assert.equal(x.payments[lone.id].ref, `XN-${lone.id}`, "a legacy row with no ref stands alone");
  });

  test("who took it, how it was charged, why it was cancelled", async () => {
    const t = await makeTeacher(db);
    const c = await makeCourse(db, w, { teacherId: t.id, fee: "2500" });
    const s = await makeStudent(db);
    await enrol(db, { studentId: s.id, courseId: c.id, tierId: w.tiers.FULL.id, since: "2026-06-01T06:00:00Z" });
    const p = await pay({ studentId: s.id, courseId: c.id, month: 9, ref: "T-2", cancelled: true, reason: "typed twice" });
    const x = await mod.loadProfileExtras(s.id);
    assert.equal(x.payments[p.id].reason, "typed twice");
    assert.equal(x.payments[p.id].tier, w.tiers.FULL.label);
    assert.ok(x.payments[p.id].by && x.payments[p.id].by!.length > 0);
  });

  test("Half months are listed for settled, non-cancelled class months only; the profile's own paid cell is unchanged", async () => {
    const t = await makeTeacher(db);
    const c = await makeCourse(db, w, { teacherId: t.id, fee: "2500" });
    const s = await makeStudent(db);
    await enrol(db, { studentId: s.id, courseId: c.id, tierId: w.tiers.FULL.id, since: "2026-06-01T06:00:00Z" });
    await pay({ studentId: s.id, courseId: c.id, month: 8, ref: "T-3", mode: "HALF" });
    await pay({ studentId: s.id, courseId: c.id, month: 9, ref: "T-4", mode: "HALF", cancelled: true });
    await pay({ studentId: s.id, courseId: c.id, month: 10, ref: "T-5", mode: "NO_CHARGE" });
    const x = await mod.loadProfileExtras(s.id);
    assert.deepEqual(x.halfMonths, [`${c.id}:2026:8`]);
    const p = await profile.loadStudentProfile(s.id);
    const row = p!.history[0];
    const idx = (m: number) => p!.months.findIndex((mo) => mo.year === 2026 && mo.month === m);
    assert.equal(row.cells[idx(8)], "paid");
    assert.equal(row.cells[idx(9)], "owed", "a cancelled Half month is still owed");
    assert.equal(row.cells[idx(10)], "paid", "a No-charge month is settled");
  });

  test("schedule text reads the DEFAULT hall; a dropped course and a course with no schedule say nothing invented", async () => {
    const t = await makeTeacher(db);
    const c = await makeCourse(db, w, { teacherId: t.id, fee: "2500" });
    const bare = await makeCourse(db, w, { teacherId: t.id, fee: "2500" });
    const hall = await db.hall.create({ data: { name: "Hall B", icon: "door" } });
    await db.schedule.create({ data: { courseId: c.id, dayOfWeek: "TUE", startTime: "14:00", endTime: "16:00", defaultHallId: hall.id } });
    await db.schedule.create({ data: { courseId: c.id, dayOfWeek: "TUE", startTime: "10:00", endTime: "11:00", active: false } });
    const s = await makeStudent(db);
    await enrol(db, { studentId: s.id, courseId: c.id, tierId: w.tiers.FULL.id, since: "2026-06-02T06:00:00Z" });
    await enrol(db, { studentId: s.id, courseId: bare.id, tierId: w.tiers.FULL.id, since: "2026-07-01T06:00:00Z" });
    const x = await mod.loadProfileExtras(s.id);
    assert.equal(x.courses[c.id].when, "Every Tuesday 2:00 PM–4:00 PM · Hall B");
    assert.equal(x.courses[bare.id].when, null);
    assert.equal(x.courses[c.id].since, "2 Jun 2026");
    assert.equal(x.registered, "15 Oct 2026");
  });

  test("extra payments: lines as '2 × T-shirt', receipt XA-n, cancelled flagged, only this student's", async () => {
    const s = await makeStudent(db);
    const other = await makeStudent(db);
    const mk = (studentId: number, cancelled = false) =>
      db.extraPayment.create({
        data: { clientRef: `ref-${Math.random()}`, studentId, total: "3500.00", takenById: w.admin.id, cancelled, lines: { create: [{ label: "T-shirt", quantity: 2, unitPrice: "1000.00", amount: "2000.00", position: 0 }, { label: "Wristband", quantity: 1, unitPrice: "1500.00", amount: "1500.00", position: 1 }] } },
      });
    const e1 = await mk(s.id);
    await mk(other.id);
    const x = await mod.loadProfileExtras(s.id);
    assert.equal(x.extras.length, 1);
    assert.equal(x.extras[0].what, "2 × T-shirt, 1 × Wristband");
    assert.equal(x.extras[0].ref, `XA-${e1.id}`);
    assert.equal(x.extras[0].total, "3500.00");
    assert.ok(x.extras[0].meta.includes(`XA-${e1.id}`));
  });
});
