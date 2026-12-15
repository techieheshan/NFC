import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

/*
 * The price lines of a SAVED day are those of the moment its figures were taken: money taken or cancelled afterwards does not move them,
 * an edit of the cash book keeps them, and a re-save takes the new ones. Real actions, real database, made-up data.
 */

const DAY = "2026-11-02";
const at = (hourUtc: number) => `${DAY}T${String(hourUtc).padStart(2, "0")}:00:00Z`;

let db: PrismaClient;
let handle: TestDatabase;
let w: World;

describe("a saved day's price lines", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(at(10));
    ({ db } = await import("@/lib/db"));
    w = await seedWorld(db);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("as saved, whatever happens to the money afterwards", async () => {
    const { saveDay } = await import("@/app/(app)/daily-summary/saved-actions");
    const { loadSavedDayAs } = await import("@/lib/saved-day/store");
    const { savedDayBreakdown } = await import("@/lib/saved-day/lines");
    const { classPriceLines } = await import("@/lib/collection-breakdown");
    const { dailySummary } = await import("@/lib/reports");

    const teacher = await makeTeacher(db, "Lines Teacher");
    const course = await makeCourse(db, w, { teacherId: teacher.id, fee: "2000", share: "25.00", name: "Lines Class" });
    const pay = async (hourUtc: number, amount = "2000.00") => {
      const s = await makeStudent(db);
      await enrol(db, { studentId: s.id, courseId: course.id, tierId: w.tiers.FULL.id, since: "2026-05-05T06:00:00Z" });
      return db.payment.create({
        data: { kind: "CLASS", studentId: s.id, courseId: course.id, billingYear: 2026, billingMonth: 11, feeTierId: w.tiers.FULL.id, amount, instituteSharePercentApplied: "25.00", takenById: w.admin.id, paidAt: new Date(at(hourUtc)) },
      });
    };
    const lines = async () => {
      const read = await loadSavedDayAs({ id: w.admin.id, role: "ADMIN" }, DAY, undefined, { compare: false, hint: false });
      assert.ok(read.saved);
      return { saved: read.saved, texts: classPriceLines(await savedDayBreakdown(read.saved), course.id).map((l) => `${l.month} · ${l.text}`) };
    };
    const seen = async () => {
      const r = await dailySummary(DAY, DAY);
      return { collected: Math.round(Number(r.totalCollected) * 100), deductions: 0 };
    };

    const first = await pay(8);
    await pay(9);
    setSession("ADMIN", w.admin.id);
    const save = await saveDay({ date: DAY, mode: "save", baseVersion: 0, doneById: w.admin.id, bringForward: "", bank: [], seen: await seen() });
    assert.ok(save.ok, JSON.stringify(save));
    const asSaved = ["Nov · Full ×2 @ 2,000.00 = 4,000.00"];
    assert.deepEqual((await lines()).texts, asSaved);

    // Later the same day: one more payment, and one of the saved ones cancelled.
    freezeClock(at(12));
    await pay(11);
    await db.payment.update({ where: { id: first.id }, data: { cancelled: true, cancelledAt: new Date(at(11)), cancelledById: w.admin.id, cancelReason: "test" } });
    assert.deepEqual((await lines()).texts, asSaved, "the frozen day keeps its own lines");

    // An edit of the cash book copies the older figures, so the lines stay too.
    const edit = await saveDay({ date: DAY, mode: "edit", baseVersion: 1, doneById: w.admin.id, bringForward: "100", bank: [] });
    assert.ok(edit.ok, JSON.stringify(edit));
    assert.deepEqual((await lines()).texts, asSaved);

    // A re-save takes the figures as they are now.
    freezeClock(at(13));
    await pay(12, "1000.00");
    const resave = await saveDay({ date: DAY, mode: "resave", baseVersion: 2, doneById: w.admin.id, bringForward: "", bank: [], seen: await seen() });
    assert.ok(resave.ok, JSON.stringify(resave));
    const after3 = await lines();
    assert.deepEqual(after3.texts, ["Nov · Full ×2 @ 2,000.00 = 4,000.00", "Nov · Full ×1 @ 1,000.00 = 1,000.00"]);
    assert.equal(after3.saved.snapshot.report.courses.find((c) => c.courseId === course.id)?.amount, "5000.00");
  });
});
