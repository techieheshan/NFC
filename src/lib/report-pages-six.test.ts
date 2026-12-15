import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import { renderToStaticMarkup } from "react-dom/server";
import type { PrismaClient } from "@prisma/client";

/*
 * The redesigned report pages and their A4 print views, rendered for real: every row the builder returns is on the screen
 * and on paper, and each role gets only what it got before (a refusal is asserted by CONTENT, rule 30).
 */

type Params = Record<string, string>;
type Page = (p: { searchParams: Promise<Params> }) => Promise<React.ReactElement>;

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let pages: Record<"schedule" | "schedulePrint" | "timetable" | "timetablePrint" | "notPaid" | "notPaidPrint" | "income" | "incomePrint", Page>;
let mine: { id: number };
let teacherLogin: string;
let courseId: number;

const html = async (page: keyof typeof pages, p: Params = {}) =>
  renderToStaticMarkup(await pages[page]({ searchParams: Promise.resolve(p) })).replace(/<!-- -->/g, "");

describe("the redesigned report pages against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-11-18T06:00:00Z"); // a Wednesday
    ({ db } = await import("@/lib/db"));
    const load = async (path: string) => (await import(path)).default as unknown as Page;
    pages = {
      schedule: await load("@/app/(app)/reports/class-schedule/page"),
      schedulePrint: await load("@/app/(app)/reports/class-schedule/print/page"),
      timetable: await load("@/app/(app)/reports/timetable/page"),
      timetablePrint: await load("@/app/(app)/reports/timetable/print/page"),
      notPaid: await load("@/app/(app)/reports/not-paid/page"),
      notPaidPrint: await load("@/app/(app)/reports/not-paid/print/page"),
      income: await load("@/app/(app)/reports/monthly-income/page"),
      incomePrint: await load("@/app/(app)/reports/monthly-income/print/page"),
    };
    w = await seedWorld(db);
    mine = await makeTeacher(db, "Mine Teacher");
    const theirs = await makeTeacher(db, "Theirs Teacher");
    const a = await makeCourse(db, w, { teacherId: mine.id, fee: "2000", name: "MineClass" });
    const b = await makeCourse(db, w, { teacherId: theirs.id, fee: "3000", name: "TheirsClass" });
    courseId = a.id;
    teacherLogin = (await db.user.create({ data: { username: "t-six", passwordHash: "x", role: "TEACHER", teacherId: mine.id } })).id;
    const hall = await db.hall.create({ data: { name: "Picasso", icon: "star" } });
    await db.schedule.create({ data: { courseId: a.id, dayOfWeek: "TUE", startTime: "14:00", endTime: "16:00", defaultHallId: hall.id } });
    await db.schedule.create({ data: { courseId: b.id, dayOfWeek: "WED", startTime: "09:00", endTime: "11:00" } });

    for (let i = 0; i < 4; i++) {
      const s = await makeStudent(db, { admissionPaid: true });
      const course = i < 2 ? a : b;
      await db.student.update({ where: { id: s.id }, data: { name: `Kid Six ${i}`, phone: `07700000${i}` } });
      await enrol(db, { studentId: s.id, courseId: course.id, tierId: w.tiers.FULL.id, since: "2026-08-05T06:00:00Z" });
      if (i === 0)
        await db.payment.create({
          data: { kind: "CLASS", studentId: s.id, amount: "2000.00", paidAt: new Date("2026-11-03T05:00:00Z"), takenById: w.staff.id, courseId: a.id, billingYear: 2026, billingMonth: 11, feeTierId: w.tiers.FULL.id, instituteSharePercentApplied: "20.00", transactionRef: "SIX-1" },
        });
    }
    const xenon = await db.expenseType.create({ data: { code: "XENON", label: "Xenon" } });
    const advance = await db.expenseType.create({ data: { code: "TEACHER_ADVANCE", label: "Teacher advance", affectsTeacherPayslip: true } });
    const expense = { date: new Date("2026-11-10T00:00:00Z"), recordedById: w.admin.id, authorizedById: w.admin.id };
    await db.expense.create({ data: { ...expense, expenseTypeId: xenon.id, amount: "123.00", reason: "Chalk and pens" } });
    await db.expense.create({ data: { ...expense, expenseTypeId: advance.id, teacherId: mine.id, amount: "250.00", reason: "Early pay" } });
    setSession("ADMIN", w.admin.id);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("a TEACHER gets not-found from not paid and month-end, screen and print; signed out gets nothing anywhere", async () => {
    setSession("TEACHER", teacherLogin);
    for (const page of ["notPaid", "notPaidPrint", "income", "incomePrint"] as const) await assert.rejects(() => html(page), { message: "NEXT_NOT_FOUND" }, page);
    setSession(null, "x");
    for (const page of Object.keys(pages) as (keyof typeof pages)[]) await assert.rejects(() => html(page), Error, page);
    setSession("ADMIN", w.admin.id);
  });

  test("a TEACHER's schedule and timetable, screen and print, hold their own class only, whatever the address asks", async () => {
    setSession("TEACHER", teacherLogin);
    for (const page of ["schedule", "schedulePrint", "timetable", "timetablePrint"] as const) {
      for (const q of [{} as Params, { teacherId: String(mine.id + 1) }]) {
        const out = await html(page, q);
        assert.ok(out.includes("MineClass"), `${page} shows their own`);
        assert.ok(!out.includes("TheirsClass"), `${page} never another's`);
      }
    }
    setSession("ADMIN", w.admin.id);
  });

  test("class schedule and timetable: both classes on screen and on paper, with time and hall; junk is ignored", async () => {
    for (const page of ["schedule", "schedulePrint"] as const) {
      const out = await html(page, { day: "junk" });
      for (const needle of ["MineClass", "TheirsClass", "Picasso", "2:00 PM", "9:00 AM"]) assert.ok(out.includes(needle), `${page} ${needle}`);
      const tue = await html(page, { day: "TUE" });
      assert.ok(tue.includes("MineClass") && !tue.includes("TheirsClass"), `${page} one day`);
    }
    for (const page of ["timetable", "timetablePrint"] as const) {
      const out = await html(page, { date: "2026-13-45" }); // not a date: this week, no crash
      for (const needle of ["MineClass", "TheirsClass", "Picasso"]) assert.ok(out.includes(needle), `${page} ${needle}`);
      assert.match(out, /15 – 21 Nov 2026/);
    }
  });

  test("not paid: the tiles count exactly the builder's rows; one course lists them; the print has every row", async () => {
    const { buildNotPaid } = await import("@/lib/report-not-paid");
    const report = await buildNotPaid(2026, 11);
    assert.equal(report.total, 3);
    const tiles = await html("notPaid");
    assert.equal([...tiles.matchAll(/data-f="count"[^>]*>(\d+)</g)].reduce((s, m) => s + Number(m[1]), 0), report.total);
    for (const r of report.rows) assert.ok(!tiles.includes(r.student), "names are behind a course tile");
    const one = await html("notPaid", { courseId: String(courseId) });
    assert.ok(one.includes("Kid Six 1") && !one.includes("Kid Six 0") && !one.includes("Kid Six 2"));
    assert.match(one, /href="tel:077000001"/);
    const paper = await html("notPaidPrint");
    for (const r of report.rows) for (const v of [r.student, r.cardNumber!, r.phone!, r.course]) assert.ok(paper.includes(v), v);
    assert.ok(!paper.includes("Kid Six 0"), "a paid student is not on the list");
    for (const junk of ["2026-13", "0999-05", "garbage"]) assert.ok((await html("notPaid", { month: junk })).includes('data-month="2026-11"'), junk);
  });

  test("month-end: every figure of the builder is on the screen and on paper, unchanged", async () => {
    const { buildMonthlyIncome } = await import("@/lib/report-monthly-income");
    const r = await buildMonthlyIncome(2026, 11);
    const i = r.institute;
    const { formatMoney } = await import("@/lib/cents");
    for (const page of ["income", "incomePrint"] as const) {
      const out = await html(page, { month: "2026-11" });
      // The paper writes money with thousands commas (9,000.00); the screen keeps the plain figure.
      const seen = (v: string) => out.includes(page === "incomePrint" && /^\d+\.\d\d$/.test(v) ? formatMoney(v) : v);
      for (const v of [i.totalCollected, i.totalTeacherShare, i.totalInstituteShare, i.admissionIncome, i.smartCardIncome, i.xenonExpenses, i.instituteProfit, r.advancesTotal, r.expensesTotal])
        assert.ok(seen(v), `${page} ${v}`);
      for (const t of r.byTeacher) for (const v of [t.teacher, t.collected, t.instituteShare, t.teacherShare, t.finalSalary]) assert.ok(seen(v), `${page} ${v}`);
      for (const e of r.expenses) assert.ok(out.includes(e.reason) && seen(e.amount), `${page} ${e.reason}`);
      for (const a of r.advances) assert.ok(out.includes(a.reason) && seen(a.amount), `${page} ${a.reason}`);
      assert.ok(out.includes("Teacher advances") && out.includes("Xenon expenses"));
    }
    for (const junk of ["0999-05", "9999-12", "garbage"]) assert.ok((await html("income", { month: junk })).includes('data-month="2026-11"'), junk);
  });
});
