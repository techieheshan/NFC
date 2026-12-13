import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

/* My students, one class at a time, against real rows. Clock frozen on 17 Nov 2026 (Colombo). */

const NOW = "2026-11-17T06:00:00Z";
let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let mod: typeof import("@/lib/my-students");

describe("my students against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    mod = await import("@/lib/my-students");
    w = await seedWorld(db);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  async function scene() {
    const me = await makeTeacher(db);
    const other = await makeTeacher(db);
    const mine = await makeCourse(db, w, { teacherId: me.id, fee: "2500" });
    const theirs = await makeCourse(db, w, { teacherId: other.id, fee: "2500" });
    const tUser = await db.user.create({ data: { username: `t-${me.id}`, passwordHash: "x", role: "TEACHER", teacherId: me.id } });
    const paid = await makeStudent(db);
    const owes = await makeStudent(db);
    const overdue = await makeStudent(db);
    const dropped = await makeStudent(db);
    const stranger = await makeStudent(db);
    for (const s of [paid, owes, overdue, dropped]) await enrol(db, { studentId: s.id, courseId: mine.id, tierId: w.tiers.FULL.id, since: "2026-08-01T06:00:00Z" });
    await enrol(db, { studentId: stranger.id, courseId: theirs.id, tierId: w.tiers.FULL.id, since: "2026-08-01T06:00:00Z" });
    await db.enrollment.updateMany({ where: { studentId: dropped.id, courseId: mine.id }, data: { status: "DROPPED" } });
    const pay = (studentId: number, courseId: number, month: number) =>
      db.payment.create({ data: { kind: "CLASS", studentId, courseId, billingYear: 2026, billingMonth: month, amount: "2500.00", feeTierId: w.tiers.FULL.id, takenById: w.admin.id, paidAt: new Date(NOW) } });
    await pay(paid.id, mine.id, 11);
    await pay(owes.id, mine.id, 10); // paid October, owes November
    // `overdue` paid neither October nor November
    return { me, mine, theirs, tUser, paid, owes, overdue, dropped, stranger };
  }

  test("ADMIN sees paid state, counts that add up, and the right rows for each filter; dropped students are not counted", async () => {
    const x = await scene();
    const admin = { id: w.admin.id, role: "ADMIN" as const };
    const all = await mod.loadMyStudents(admin, { courseId: x.mine.id, show: "all" });
    assert.equal(all.showPaid, true);
    assert.deepEqual(all.month, { year: 2026, month: 11 });
    assert.deepEqual(all.counts, { students: 3, paid: 1, notYet: 2, free: 0 });
    const st = new Map(all.rows.map((r) => [r.id, r.state]));
    assert.deepEqual([st.get(x.paid.id), st.get(x.owes.id), st.get(x.overdue.id)], ["paid", "notPaid", "overdue"]);
    assert.equal(all.rows.length, 3);
    assert.equal(all.droppedCount, 1);

    const np = await mod.loadMyStudents(admin, { courseId: x.mine.id, show: "notpaid" });
    assert.deepEqual(np.rows.map((r) => r.id).sort(), [x.owes.id, x.overdue.id].sort());
    const dr = await mod.loadMyStudents(admin, { courseId: x.mine.id, show: "dropped" });
    assert.deepEqual(dr.rows.map((r) => r.id), [x.dropped.id]);
    const q = await mod.loadMyStudents(admin, { courseId: x.mine.id, show: "all", q: "zzz-nobody" });
    assert.equal(q.rows.length, 0);
    assert.equal(q.counts?.students, 3, "the counts are for the whole class, not the search");
  });

  test("a TEACHER gets no paid state at all, only their own class, and cannot reach another teacher's class through the address", async () => {
    const x = await scene();
    const t = { id: x.tUser.id, role: "TEACHER" as const };
    const v = await mod.loadMyStudents(t, { courseId: x.theirs.id, teacherId: 999999, show: "notpaid" });
    assert.equal(v.showPaid, false);
    assert.deepEqual(v.options.map((o) => o.id), [x.mine.id], "only their own class is offered");
    assert.equal(v.selected?.id, x.mine.id, "asking for another teacher's class falls back to their own");
    assert.ok(v.rows.every((r) => r.state === null), "no payment state was loaded");
    assert.ok(!v.rows.some((r) => r.id === x.stranger.id));
    assert.deepEqual(v.counts, { students: 3, paid: 0, notYet: 0, free: 0 }, "no paid / not-yet figures for a teacher");
    assert.equal(v.rows.length, 3, "'not paid' means nothing to a teacher: they see the whole active class");
  });

  test("a teacher login with no Teacher attached is blocked and sees nothing", async () => {
    const loose = await db.user.create({ data: { username: "t-loose-ms", passwordHash: "x", role: "TEACHER" } });
    const v = await mod.loadMyStudents({ id: loose.id, role: "TEACHER" }, { show: "all" });
    assert.deepEqual([v.blocked, v.options.length, v.rows.length, v.selected], [true, 0, 0, null]);
  });
});
