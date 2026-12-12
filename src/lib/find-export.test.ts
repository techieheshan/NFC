import { dbSkip, enrol, freezeClock, makeCourse, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import type { PrismaClient } from "@prisma/client";

/* The old student-search "Download PDF", restored on Find a student: the same seven columns over the CURRENT results, read-only, guarded. */

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let a: typeof import("@/app/(app)/search/actions");

describe("Find a student: Download PDF rows", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-12-10T10:00:00Z");
    ({ db } = await import("@/lib/db"));
    a = await import("@/app/(app)/search/actions");
    w = await seedWorld(db);
    const t = await makeTeacher(db, "Mr Export");
    const physics = await makeCourse(db, w, { teacherId: t.id, fee: "2500", name: "Physics 2027" });
    const mk = (name: string, o: { card: string | null; phone?: string; school?: string; paid?: boolean }) =>
      db.student.create({ data: { name, cardNumber: o.card, phone: o.phone, school: o.school, admissionPaid: o.paid ?? false } });
    const nimal = await mk("Nimal Perera", { card: "0186-0001-1000", phone: "0771234567", school: "Royal College", paid: true });
    await mk("Kamal Silva", { card: null, school: "Ananda College" });
    await enrol(db, { studentId: nimal.id, courseId: physics.id, tierId: w.tiers.FULL.id, since: "2026-11-01T06:00:00Z" });
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("the old columns, in the order Find lists them: name, card, grade, phone, school, admission, enrolments", async () => {
    setSession("STAFF", String(w.staff.id));
    const out = await a.exportFindStudents({ q: "perera" });
    assert.deepEqual(out.head, ["Name", "Card number", "Grade", "Phone", "School", "Admission", "Enrolments"]);
    assert.equal(out.total, 1);
    assert.equal(out.capped, false);
    assert.equal(out.rows[0][0], "Nimal Perera");
    assert.equal(out.rows[0][1], "0186-0001-1000");
    assert.equal(out.rows[0][3], "0771234567");
    assert.equal(out.rows[0][4], "Royal College");
    assert.equal(out.rows[0][5], "Paid");
    assert.match(out.rows[0][6], /Physics 2027/);
  });

  test("missing values read as a dash, an unpaid admission reads Owing, a filter narrows the export like the screen", async () => {
    setSession("ADMIN", String(w.admin.id));
    const all = await a.exportFindStudents({ school: "Ananda College" });
    assert.equal(all.rows.length, 1);
    assert.deepEqual(all.rows[0].slice(1, 4), ["—", "—", "—"]);
    assert.equal(all.rows[0][5], "Owing");
    assert.equal(all.rows[0][6], "—");
  });

  test("nothing to export without a filter, junk is ignored (not an error), and the read writes nothing", async () => {
    setSession("STAFF", String(w.staff.id));
    const before = await db.student.count();
    assert.deepEqual((await a.exportFindStudents({})).rows, []);
    assert.deepEqual((await a.exportFindStudents({ q: "perera", status: "bogus", year: "x" })).rows.map((r) => r[0]), ["Nimal Perera"]);
    assert.equal(await db.student.count(), before);
  });

  test("a teacher and a signed-out caller are refused", async () => {
    setSession("TEACHER", String(w.admin.id));
    await assert.rejects(a.exportFindStudents({ q: "perera" }));
    setSession(null);
    await assert.rejects(a.exportFindStudents({ q: "perera" }));
  });
});
