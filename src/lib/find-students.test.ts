import { dbSkip, enrol, freezeClock, makeCourse, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import { renderToStaticMarkup } from "react-dom/server";
import type { PrismaClient } from "@prisma/client";

/*
 * Search v2 — Find a student, against a real database: the forgiving search, card and phone, the filters, the month
 * status (proven equal to the Not-paid report for every student), Show more, permissions, and the Payments tab kept.
 */

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let f: typeof import("@/lib/find-students");
let notPaid: typeof import("@/lib/report-not-paid");
let actions: typeof import("@/app/(app)/search/actions");
let Page: typeof import("@/app/(app)/search/page").default;
let physics: { id: number };
let chem: { id: number };
let grade2: { id: number };
const ids: Record<string, number> = {};

const page = async (p: Record<string, string>) => renderToStaticMarkup(await Page({ searchParams: Promise.resolve(p), params: Promise.resolve({}) } as never));
const names = (r: { hits: { name: string }[] }) => r.hits.map((h) => h.name);

describe("Search v2 against a real database", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock("2026-11-20T06:00:00Z");
    ({ db } = await import("@/lib/db"));
    f = await import("@/lib/find-students");
    notPaid = await import("@/lib/report-not-paid");
    actions = await import("@/app/(app)/search/actions");
    ({ default: Page } = await import("@/app/(app)/search/page"));
    w = await seedWorld(db);
    const t = await makeTeacher(db, "Mr Search");
    physics = await makeCourse(db, w, { teacherId: t.id, fee: "2500", name: "Physics 2027" });
    grade2 = await db.grade.create({ data: { label: "2028 A/L" } });
    chem = await db.course.create({
      data: { name: "Chemistry 2028", teacherId: t.id, subjectId: w.subject.id, gradeId: grade2.id, streamId: w.stream.id, classTypeId: w.classType.id, defaultFee: "2000", instituteSharePercent: "20.00" },
    });
    const closed = await makeCourse(db, w, { teacherId: t.id, fee: "1000", name: "Closed course" });
    await db.course.update({ where: { id: closed.id }, data: { active: false } });

    const student = async (key: string, o: { name: string; card?: string | null; phone?: string; school?: string }) => {
      const s = await db.student.create({ data: { name: o.name, cardNumber: o.card === undefined ? `0186-0001-${1000 + Object.keys(ids).length}` : o.card, phone: o.phone, school: o.school } });
      ids[key] = s.id;
      return s;
    };
    const pay = async (studentId: number, courseId: number, o: { cancelled?: boolean; mode?: "HALF" | "NO_CHARGE"; month?: number } = {}) =>
      db.payment.create({
        data: {
          kind: "CLASS", studentId, courseId, amount: o.mode === "NO_CHARGE" ? "0.00" : "2500.00", paidAt: new Date("2026-11-05T06:00:00Z"), takenById: w.staff.id,
          billingYear: 2026, billingMonth: o.month ?? 11, feeTierId: w.tiers.FULL.id, chargeMode: o.mode ?? null, cancelled: o.cancelled ?? false,
          ...(o.cancelled ? { cancelledById: w.admin.id, cancelledAt: new Date(), cancelReason: "x" } : {}),
        },
      });
    const since = "2026-08-01T06:00:00Z";

    await student("perera", { name: "Nimal Perera", school: "Royal College", phone: "077 123 4567" });
    await student("pereira", { name: "Nimali Pereira", school: "Visakha Vidyalaya" });
    await student("peiris", { name: "Nimal Peiris", school: "Royal College" });
    await student("fernando", { name: "Nimal Fernando", school: "Royal College" });
    await student("silva", { name: "Kamal Silva", school: "Ananda College", card: null });
    await student("nocard", { name: "Sahan Dias", card: null, phone: "0712223334" });

    // statuses for November 2026
    await enrol(db, { studentId: ids.perera, courseId: physics.id, tierId: w.tiers.FULL.id, since });
    await pay(ids.perera, physics.id); // paid
    await enrol(db, { studentId: ids.pereira, courseId: physics.id, tierId: w.tiers.FULL.id, since });
    await pay(ids.pereira, physics.id, { cancelled: true }); // a cancelled payment never clears a month: owes
    await enrol(db, { studentId: ids.peiris, courseId: chem.id, tierId: w.tiers.FREE.id, since }); // free tier: free
    await enrol(db, { studentId: ids.fernando, courseId: physics.id, tierId: w.tiers.HALF.id, since });
    await pay(ids.fernando, physics.id, { mode: "NO_CHARGE" }); // a No-charge month is settled: paid
    await enrol(db, { studentId: ids.fernando, courseId: chem.id, tierId: w.tiers.FULL.id, since });
    await pay(ids.fernando, chem.id, { month: 10 }); // October paid, November not: owes
    await enrol(db, { studentId: ids.silva, courseId: closed.id, tierId: w.tiers.FULL.id, since }); // inactive course only: free
    await enrol(db, { studentId: ids.nocard, courseId: chem.id, tierId: w.tiers.FULL.id, since, status: "DROPPED" }); // dropped only: free

    // 60 more for Show more, all at one school
    for (let i = 0; i < 60; i++) await db.student.create({ data: { name: `Many Kid ${String(i).padStart(2, "0")}`, cardNumber: `MK-${i}`, school: "Big School" } });
    setSession("STAFF", w.staff.id);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("'nimal pere': Nimal Perera and Nimali Pereira first, Nimal Peiris as a close name; never Fernando or Silva", async () => {
    const r = await f.findStudents({ q: "nimal pere" });
    assert.deepEqual(names(r), ["Nimal Perera", "Nimali Pereira", "Nimal Peiris"]);
    assert.deepEqual(r.hits.map((h) => h.close), [false, false, true]);
    assert.equal(r.total, 3);
  });

  test("any order, any case, extra spaces; one letter wrong", async () => {
    const r = await f.findStudents({ q: "  PERERA   nimal " });
    assert.deepEqual(names(r), ["Nimal Perera", "Nimali Pereira"]);
    assert.deepEqual(r.hits.map((h) => h.close), [false, true], "Pereira is two letters from Perera: a close name");
    assert.deepEqual(names(await f.findStudents({ q: "kamel silva" })), ["Kamal Silva"]);
  });

  test("part of a card number, typed with or without dashes; the last digits of a phone", async () => {
    const card = (await db.student.findUniqueOrThrow({ where: { id: ids.perera } })).cardNumber!;
    assert.deepEqual(names(await f.findStudents({ q: card.slice(-4) })), ["Nimal Perera"]);
    assert.deepEqual(names(await f.findStudents({ q: card.replace(/-/g, " ") })), ["Nimal Perera"]);
    assert.deepEqual(names(await f.findStudents({ q: "4567" })), ["Nimal Perera"], "phone 077 123 4567 ends in 4567");
    assert.deepEqual(names(await f.findStudents({ q: "3334" })), ["Sahan Dias"]);
    assert.deepEqual(names(await f.findStudents({ q: "1234" })), [], "the MIDDLE of a phone is not a match");
  });

  test("filters: school, year, course, active; together with typed words", async () => {
    assert.deepEqual(names(await f.findStudents({ school: "royal college" })), ["Nimal Fernando", "Nimal Peiris", "Nimal Perera"]);
    assert.deepEqual(names(await f.findStudents({ gradeId: grade2.id })), ["Nimal Fernando", "Nimal Peiris"]);
    assert.deepEqual(names(await f.findStudents({ courseId: physics.id })), ["Nimal Fernando", "Nimal Perera", "Nimali Pereira"]);
    assert.deepEqual(names(await f.findStudents({ status: "active", school: "Royal College" })), ["Nimal Fernando", "Nimal Peiris", "Nimal Perera"]);
    assert.ok(!names(await f.findStudents({ status: "active" })).includes("Sahan Dias"), "a dropped class is not active");
    assert.deepEqual(names(await f.findStudents({ q: "nimal", courseId: physics.id })), ["Nimal Fernando", "Nimal Perera", "Nimali Pereira"]);
  });

  test("the status chip: Paid / Owes / Free, and Owes is EXACTLY the Not-paid report's list for this month", async () => {
    const st = await f.monthStatuses(Object.values(ids));
    assert.equal(st.get(ids.perera), "paid");
    assert.equal(st.get(ids.pereira), "owes", "a cancelled payment does not clear the month");
    assert.equal(st.get(ids.peiris), "free", "free tier");
    assert.equal(st.get(ids.fernando), "owes", "No charge on one class, the other unpaid");
    assert.equal(st.get(ids.silva), "free", "only an inactive course");
    assert.equal(st.get(ids.nocard), "free", "only a dropped class");
    const all = await db.student.findMany({ select: { id: true } });
    const every = await f.monthStatuses(all.map((s) => s.id));
    const report = await notPaid.buildNotPaid(2026, 11);
    const owesByReport = new Set(report.rows.map((r) => r.studentId));
    const owesByChip = new Set([...every].filter(([, s]) => s === "owes").map(([id]) => id));
    assert.deepEqual([...owesByChip].sort(), [...owesByReport].sort());
  });

  test("status filters 'Owes this month' and 'Free'", async () => {
    assert.deepEqual(names(await f.findStudents({ status: "owes" })), ["Nimal Fernando", "Nimali Pereira"]);
    assert.ok(names(await f.findStudents({ status: "free", q: "nimal" })).includes("Nimal Peiris"));
    assert.deepEqual(names(await f.findStudents({ status: "owes", q: "pereira" })), ["Nimali Pereira"]);
  });

  test("at most 50 shown, Show more adds 50; the total is always the whole count", async () => {
    const r = await f.findStudents({ school: "Big School" });
    assert.equal(r.total, 60);
    assert.equal(r.hits.length, 50);
    assert.equal((await f.findStudents({ school: "Big School" }, 100)).hits.length, 60);
    assert.equal(f.parseFindParams({ show: "100" }).show, 100);
    assert.equal(f.parseFindParams({ show: "99999" }).show, 500);
    assert.equal(f.parseFindParams({ show: "junk" }).show, 50);
  });

  test("nothing typed and no filter: nothing searched; junk in the address is ignored", async () => {
    assert.deepEqual(await f.findStudents({}), { total: 0, hits: [], searched: false });
    const p = f.parseFindParams({ status: "everyone", year: "-3", course: "1e9x", q: "   " });
    assert.deepEqual({ ...p }, { q: undefined, school: undefined, gradeId: undefined, courseId: undefined, status: undefined, show: 50 });
  });

  test("the count action equals the list's total, and refuses TEACHER and signed-out callers", async () => {
    assert.equal(await actions.countFindStudents({ school: "Big School" }), 60);
    assert.equal(await actions.countFindStudents({ q: "nimal pere" }), 3);
    assert.equal(await actions.countFindStudents({ status: "owes", q: 5 as never }), 2, "a non-string value is ignored, not a crash");
    for (const role of [null, "TEACHER"] as const) {
      setSession(role, "x");
      await assert.rejects(() => actions.countFindStudents({ q: "nimal" }), /Not authorised/);
    }
    setSession("STAFF", w.staff.id);
  });

  test("the page: TEACHER and signed-out get not-found by content; STAFF and ADMIN get the screens", async () => {
    for (const role of [null, "TEACHER"] as const) {
      setSession(role, "x");
      let content = "";
      await assert.rejects(async () => { content = await page({ view: "find", q: "nimal" }); }, { message: "NEXT_NOT_FOUND" });
      assert.equal(content, "");
    }
    for (const [role, id] of [["STAFF", w.staff.id], ["ADMIN", w.admin.id]] as const) {
      setSession(role, id);
      const start = await page({});
      assert.match(start, /Name or number/);
      assert.match(start, /href="\/search\?view=find"/);
      assert.match(start, /href="\/search\?tab=payments"/);
      const found = await page({ view: "find", q: "nimal pere", status: "owes" });
      assert.match(found, /Nimali Pereira/);
      assert.ok(!found.includes("Nimal Perera<"), "filtered to Owes");
      assert.match(found, /Owes this month/);
      assert.match(found, /href="\/students\/\d+"/);
    }
  });

  test("the page: close names are labelled; the empty result says so; a filter chip removes only itself", async () => {
    const out = await page({ view: "find", q: "nimal pere" });
    assert.match(out, /Close names/);
    const empty = await page({ view: "find", q: "zzzz qqqq", school: "Royal College" });
    assert.match(empty, /No students match\./);
    assert.match(empty, /Clear all filters/);
    const chips = await page({ view: "find", q: "nimal", school: "Royal College", status: "owes" });
    assert.match(chips, /<a aria-label="Remove filter School: Royal College"[^>]*href="\/search\?view=find&amp;q=nimal&amp;status=owes"/);
    assert.match(chips, /<a aria-label="Remove filter Owes this month"[^>]*href="\/search\?view=find&amp;q=nimal&amp;school=Royal\+College"/);
  });

  test("the Payments tab is still there, unchanged; an old Students-tab address opens Find with what it asked for", async () => {
    const pay = await page({ tab: "payments" });
    assert.match(pay, /Include cancelled/);
    assert.match(pay, /Student \(card number or name\)/);
    const old = await page({ tab: "students", name: "perera" });
    assert.match(old, /Find a student/);
    assert.match(old, /Nimal Perera/);
  });
});
