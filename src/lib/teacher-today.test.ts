import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

/* The teacher's home reads only their own classes, with the resolved hall and active enrolments. Clock frozen on Tue 17 Nov 2026 (Colombo). */

const NOW = "2026-11-17T06:00:00Z";
let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let mod: typeof import("@/lib/teacher-today");

describe("teacher today against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    mod = await import("@/lib/teacher-today");
    w = await seedWorld(db);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("a teacher sees only their own classes today, with the hall and the active student count; another teacher's class never appears", async () => {
    const me = await makeTeacher(db, "Ms. Me");
    const other = await makeTeacher(db, "Mr. Other");
    const user = await db.user.create({ data: { username: "t-me", passwordHash: "x", role: "TEACHER", teacherId: me.id } });
    const mine = await makeCourse(db, w, { teacherId: me.id, fee: "2500" });
    const theirs = await makeCourse(db, w, { teacherId: other.id, fee: "2500" });
    const hallA = await db.hall.create({ data: { name: "Hall A", icon: "door" } });
    const hallC = await db.hall.create({ data: { name: "Hall C", icon: "door" } });
    const sch = await db.schedule.create({ data: { courseId: mine.id, dayOfWeek: "TUE", startTime: "14:00", endTime: "16:00", defaultHallId: hallA.id } });
    await db.schedule.create({ data: { courseId: theirs.id, dayOfWeek: "TUE", startTime: "14:00", endTime: "16:00", defaultHallId: hallA.id } });
    await db.schedule.create({ data: { courseId: mine.id, dayOfWeek: "WED", startTime: "09:00", endTime: "10:00" } });
    for (let i = 0; i < 3; i++) {
      const s = await makeStudent(db);
      await enrol(db, { studentId: s.id, courseId: mine.id, tierId: w.tiers.FULL.id, since: "2026-06-01T06:00:00Z" });
    }
    const dropped = await makeStudent(db);
    await enrol(db, { studentId: dropped.id, courseId: mine.id, tierId: w.tiers.FULL.id, since: "2026-06-01T06:00:00Z" });
    await db.enrollment.updateMany({ where: { studentId: dropped.id, courseId: mine.id }, data: { status: "DROPPED" } });

    let r = await mod.loadTeacherToday({ id: user.id, role: "TEACHER" });
    assert.equal(r.date, "2026-11-17");
    assert.equal(r.name, "Ms. Me");
    assert.equal(r.classes.length, 1, "Tuesday only; the Wednesday class and the other teacher's class are absent");
    assert.deepEqual([r.classes[0].hall, r.classes[0].students, r.classes[0].extra], ["Hall A", 3, false], "a dropped enrolment is not counted");

    // a one-day hall override shows today's hall, not the default
    await db.hallAllocationOverride.create({ data: { date: new Date("2026-11-17T00:00:00.000Z"), scheduleId: sch.id, hallId: hallC.id, createdById: w.admin.id } });
    r = await mod.loadTeacherToday({ id: user.id, role: "TEACHER" });
    assert.equal(r.classes[0].hall, "Hall C");
  });

  test("an additional class today is listed and marked extra; a teacher login with no Teacher attached sees nothing", async () => {
    const me = await makeTeacher(db, "Mr. Extra");
    const user = await db.user.create({ data: { username: "t-extra", passwordHash: "x", role: "TEACHER", teacherId: me.id } });
    const c = await makeCourse(db, w, { teacherId: me.id, fee: "2500" });
    await db.additionalClass.create({ data: { courseId: c.id, date: new Date("2026-11-17T00:00:00.000Z"), startTime: "18:00", endTime: "19:00" } });
    const r = await mod.loadTeacherToday({ id: user.id, role: "TEACHER" });
    assert.deepEqual(r.classes.map((x) => [x.extra, x.hall, x.students]), [[true, null, 0]]);

    const loose = await db.user.create({ data: { username: "t-loose", passwordHash: "x", role: "TEACHER" } });
    const none = await mod.loadTeacherToday({ id: loose.id, role: "TEACHER" });
    assert.deepEqual([none.attached, none.name, none.classes.length], [false, null, 0]);
  });
});
