import "@/test-support/server-stubs";
import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";

import type { PrismaClient } from "@prisma/client";

/*
 * Job 4b: who sees what about the fee tier. The tier is changed by an ADMIN only (`changeFeeTier` refuses everyone else — proven in the
 * registration tests); these tests prove the SCREENS say so: an admin finds a "Change fee" control on the Registration row and a
 * "Change fee tier" link on the student profile, a staff login sees the tier and the sentence "Only an admin can change the fee tier",
 * and no control that cannot work.
 */

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let ProfilePage: typeof import("@/app/(app)/students/[id]/page").default;
let studentId: number;

describe("fee tier: admin control, staff sentence", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-12-12T07:00:00Z");
    ({ db } = await import("@/lib/db"));
    ({ default: ProfilePage } = await import("@/app/(app)/students/[id]/page"));
    w = await seedWorld(db);
    const course = await makeCourse(db, w, { teacherId: (await makeTeacher(db)).id, fee: "2000", name: "ICT 2027 Theory" });
    const s = await makeStudent(db, { admissionPaid: true });
    studentId = s.id;
    await enrol(db, { studentId: s.id, courseId: course.id, tierId: w.tiers.HALF.id, since: "2026-05-05T06:00:00Z" });
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  const profile = async () => renderToStaticMarkup(await ProfilePage({ params: Promise.resolve({ id: String(studentId) }), searchParams: Promise.resolve({}) }));

  test("student profile: ADMIN gets a link to change the tier, STAFF gets the sentence and no link", async () => {
    setSession("ADMIN", w.admin.id);
    const admin = await profile();
    assert.match(admin, new RegExp(`href="/registration\\?studentId=${studentId}"[^>]*>Change fee tier<`));
    assert.ok(!admin.includes("Only an admin can change the fee tier"));

    setSession("STAFF", w.staff.id);
    const staff = await profile();
    assert.ok(staff.includes("Only an admin can change the fee tier."));
    assert.ok(!staff.includes("Change fee tier"));
    assert.ok(staff.includes("Half"), "the tier itself is still shown, read-only");
  });

  test("registration row: the admin's class is a 44 px target for the fee; staff get the sentence and no fee control", async () => {
    const { ClassDetails, EnrolmentRow } = await import("@/app/(app)/registration/existing-student");
    const enrolment = { id: 1, courseId: 1, course: "ICT 2027 Theory", teacher: "A. Teacher", subjectIcon: null, feeTier: "Half", feeTierId: 2, status: "ACTIVE" as const, payments: 1, attendance: 0 };
    const forAdmin = renderToStaticMarkup(createElement(EnrolmentRow, { enrolment, onOpen: () => {}, canChangeFee: true }));
    assert.match(forAdmin, /class="[^"]*min-h-11[^"]*"[^>]*aria-label="Change fee for ICT 2027 Theory"/);
    assert.ok(forAdmin.includes("A. Teacher"), "the teacher is named under the class");
    const forStaff = renderToStaticMarkup(createElement(EnrolmentRow, { enrolment, onOpen: () => {} }));
    assert.ok(!forStaff.includes("Change fee"), "no hidden control");
    assert.ok(forStaff.includes("Half"));
    const sheet = renderToStaticMarkup(createElement(ClassDetails, { enrolment, adminOnlyNote: true }));
    assert.ok(sheet.includes("Only an admin can change the fee tier"));
    assert.ok(sheet.includes("Half"));
  });
});
