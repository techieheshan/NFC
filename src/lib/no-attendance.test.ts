import { dbSkip, enrol, freezeClock, makeCourse, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

/*
 * "No attendance" marks a No-charge month the student never attended, and nothing else. Nov 2026: three No-charge months written
 * by the real takePayment (one student never came, one came in November, one came only in October) and one Full month.
 */

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let course: { id: number };
let pay: typeof import("@/app/(app)/payment/actions");

describe("No attendance on No-charge months", { skip: dbSkip }, () => {
  const ids: Record<string, number> = {};

  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-11-10T06:00:00Z");
    ({ db } = await import("@/lib/db"));
    pay = await import("@/app/(app)/payment/actions");
    w = await seedWorld(db, { admissionFee: "1300", smartCardFee: "500" });
    course = await makeCourse(db, w, { teacherId: (await makeTeacher(db)).id, fee: "2500", name: "QuietCourse" });
    setSession("ADMIN", w.admin.id);
    const marks: Record<string, string | null> = { never: null, came: "2026-11-03", october: "2026-10-28", full: null };
    for (const [name, mark] of Object.entries(marks)) {
      const s = await db.student.create({ data: { name, cardNumber: `NA-${name}` } });
      ids[name] = s.id;
      await enrol(db, { studentId: s.id, courseId: course.id, tierId: w.tiers.FULL.id, since: "2026-09-05T06:00:00Z" });
      if (mark) {
        await db.attendance.create({ data: { studentId: s.id, courseId: course.id, date: new Date(`${mark}T00:00:00Z`), method: "SEARCH", markedById: w.admin.id, clientRef: `na-${name}` } });
      }
      const res = await pay.takePayment({ studentId: s.id, admission: false, smartCard: false, comboDecisions: [], classMonths: [{ courseId: course.id, year: 2026, month: 11, mode: name === "full" ? "FULL" : "NO_CHARGE" }] });
      assert.equal(res.ok, true, JSON.stringify(res));
    }
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("counts only the No-charge months with no mark in that month", async () => {
    const { noAttendanceCount } = await import("@/lib/no-attendance");
    assert.equal(await noAttendanceCount("2026-11-10", "2026-11-10"), 2); // never, october-only
    assert.equal(await noAttendanceCount("2026-11-09", "2026-11-09"), 0); // nothing recorded that day
  });

  test("the Half and No charge report flags those two rows and no other", async () => {
    const { buildHalfNoChargeReport } = await import("@/lib/report-half-no-charge");
    const r = await buildHalfNoChargeReport({ year: 2026, month: 11 });
    const flagged = r.rows.filter((x) => x.noAttendance).map((x) => x.studentId).sort();
    assert.deepEqual(flagged, [ids.never, ids.october].sort());
    assert.ok(!("noAttendance" in r.rows.find((x) => x.studentId === ids.came)!));
  });

  test("the Daily Summary line says how many, and says nothing when there are none", async () => {
    const { ofWhichLines } = await import("@/app/(app)/daily-summary/extra-lines");
    const report = { noChargeMonths: { count: 3 } };
    assert.equal(ofWhichLines(report, 2)[0].label, "No-charge months (3): nothing charged, 2 with no attendance");
    assert.equal(ofWhichLines(report)[0].label, "No-charge months (3): nothing charged");
  });
});
