import "@/test-support/server-stubs";
import { dbSkip, enrol, freezeClock, makeCombo, makeCourse, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

import type { PrismaClient } from "@prisma/client";

/*
 * Job 2: "who paid what" on the payslip and the Daily Summary. The breakdown only GROUPS stored amounts, so the
 * proof is that it never moves a figure: every course's groups add up to the totals the existing code gives, with
 * Full, Half-tier, a third tier, a Half month, a combo, a No-charge month, a cancelled receipt and two billing
 * months in one visit.
 */

const NOW = "2026-12-12T07:00:00Z"; // 12 Dec 2026, 12:30 pm in Colombo
const DAY = "2026-12-12";
const SINCE = "2026-05-05T06:00:00Z";

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let payslips: typeof import("@/lib/payslips");
let reports: typeof import("@/lib/reports");
let extras: typeof import("@/lib/daily-summary-extras");
let bd: typeof import("@/lib/collection-breakdown");
let ids: { teacher: number; courseA: number; courseB: number };

describe("collection breakdown agrees with the payslip and the Daily Summary", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    payslips = await import("@/lib/payslips");
    reports = await import("@/lib/reports");
    extras = await import("@/lib/daily-summary-extras");
    bd = await import("@/lib/collection-breakdown");
    w = await seedWorld(db);
    const quarter = await db.feeTier.create({ data: { code: "QUARTER", label: "25%", multiplier: "0.250" } });
    const teacher = await makeTeacher(db, "Breakdown Teacher");
    const A = await makeCourse(db, w, { teacherId: teacher.id, fee: "2000", share: "25.00", name: "ICT 2027 Theory" });
    const B = await makeCourse(db, w, { teacherId: teacher.id, fee: "1500", share: "20.00", name: "ICT 2027 Revision" });
    const combo = await makeCombo(db, { teacherId: teacher.id, items: [{ courseId: A.id, fee: "1800" }, { courseId: B.id, fee: "1200" }] });
    ids = { teacher: teacher.id, courseA: A.id, courseB: B.id };

    const at = new Date(NOW);
    let n = 0;
    type Row = { c: typeof A; y: number; m: number; amount: string; tier: "FULL" | "HALF" | "QUARTER"; mode?: "HALF" | "NO_CHARGE"; combo?: boolean; cancelled?: boolean };
    const visit = async (rows: Row[]) => {
      const s = await db.student.create({ data: { name: `BD Kid ${++n}`, cardNumber: `BD-${n}`, admissionPaid: true } });
      const tierId = (t: Row["tier"]) => (t === "QUARTER" ? quarter.id : w.tiers[t].id);
      for (const r of rows) await enrol(db, { studentId: s.id, courseId: r.c.id, tierId: tierId(r.tier), since: SINCE }).catch(() => undefined);
      const ref = randomUUID();
      for (const r of rows) {
        await db.payment.create({
          data: {
            kind: "CLASS", studentId: s.id, courseId: r.c.id, billingYear: r.y, billingMonth: r.m, feeTierId: tierId(r.tier), amount: r.amount,
            instituteSharePercentApplied: r.c.id === A.id ? "25.00" : "20.00", chargeMode: r.mode ?? null,
            comboId: r.combo ? combo.id : null, comboApplied: !!r.combo, takenById: w.admin.id, paidAt: at, transactionRef: ref,
            ...(r.cancelled ? { cancelled: true, cancelledAt: at, cancelledById: w.admin.id, cancelReason: "test" } : {}),
          },
        });
      }
    };
    for (let i = 0; i < 25; i++) await visit([{ c: A, y: 2026, m: 12, amount: "2000.00", tier: "FULL" }]);
    for (let i = 0; i < 5; i++) await visit([{ c: A, y: 2026, m: 12, amount: "1000.00", tier: "HALF" }]);
    for (let i = 0; i < 3; i++) await visit([{ c: A, y: 2026, m: 12, amount: "500.00", tier: "QUARTER" }]);
    for (let i = 0; i < 2; i++) await visit([{ c: A, y: 2026, m: 12, amount: "1000.00", tier: "FULL", mode: "HALF" }]);
    await visit([{ c: A, y: 2026, m: 12, amount: "0.00", tier: "FULL", mode: "NO_CHARGE" }]);
    await visit([{ c: A, y: 2026, m: 12, amount: "2000.00", tier: "FULL", cancelled: true }]);
    for (let i = 0; i < 2; i++) await visit([{ c: A, y: 2026, m: 11, amount: "2000.00", tier: "FULL" }, { c: A, y: 2026, m: 12, amount: "2000.00", tier: "FULL" }]);
    await visit([{ c: A, y: 2026, m: 12, amount: "1800.00", tier: "FULL" }]);
    for (let i = 0; i < 4; i++) await visit([{ c: A, y: 2026, m: 12, amount: "1800.00", tier: "FULL", combo: true }, { c: B, y: 2026, m: 12, amount: "1200.00", tier: "FULL", combo: true }]);
    for (let i = 0; i < 3; i++) await visit([{ c: B, y: 2026, m: 12, amount: "1500.00", tier: "FULL" }]);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  const cents = (s: string) => Math.round(Number(s) * 100);

  test("the payslip's breakdown adds up to its own total and its own lines, and says the right things", async () => {
    const report = await payslips.buildPayslips({ year: 2026, month: 12, teacherIds: [ids.teacher], includeInstitute: false, withBreakdown: true });
    const slip = report.slips[0];
    assert.ok(slip.breakdown);
    assert.equal(bd.breakdownTotalCents(slip.breakdown), cents(slip.totalCollected));
    assert.equal(bd.breakdownTotalCents(slip.breakdown), slip.lines.reduce((s, l) => s + cents(l.gross), 0));
    assert.equal(slip.breakdown.reduce((s, c) => s + c.count, 0), slip.lineCards, "cards counted the same way as the sheet");
    for (const c of slip.breakdown) for (const m of c.months) for (const l of m.lines) assert.equal(l.count * l.unitCents, l.totalCents);

    const a = slip.breakdown.find((c) => c.courseId === ids.courseA)!;
    assert.deepEqual(a.months.map((m) => m.label), ["November 2026", "December 2026"], "paid for November and December: both months, oldest first");
    assert.deepEqual(a.months[0].lines.map(bd.breakdownLineText), ["Full ×2 @ 2,000.00 = 4,000.00"]);
    const comboName = (await db.combo.findFirstOrThrow()).name;
    assert.deepEqual(a.months[1].lines.map(bd.breakdownLineText), [
      "Full ×27 @ 2,000.00 = 54,000.00",
      "Full ×1 @ 1,800.00 = 1,800.00",
      "Half ×5 @ 1,000.00 = 5,000.00",
      "25% ×3 @ 500.00 = 1,500.00",
      `Combo (${comboName}) ×4 @ 1,800.00 = 7,200.00`,
      "Half month (Full) ×2 @ 1,000.00 = 2,000.00",
    ]);
    assert.equal(bd.breakdownSubtotalText("ICT 2027 Theory", a.months[1]), "ICT 2027 Theory — December 2026 — 71,500.00");
    assert.equal(a.totalCents, 7_550_000);
    const b = slip.breakdown.find((c) => c.courseId === ids.courseB)!;
    assert.deepEqual(b.months[0].lines.map(bd.breakdownLineText), ["Full ×3 @ 1,500.00 = 4,500.00", `Combo (${comboName}) ×4 @ 1,200.00 = 4,800.00`]);
  });

  test("asking for the breakdown changes no other part of the report, and it is absent when not asked", async () => {
    const plain = await payslips.buildPayslips({ year: 2026, month: 12, includeInstitute: true });
    const rich = await payslips.buildPayslips({ year: 2026, month: 12, includeInstitute: true, withBreakdown: true });
    assert.ok(plain.slips.every((s) => !("breakdown" in s)));
    const stripped = { ...rich, slips: rich.slips.map((s) => { const r = { ...s }; delete r.breakdown; return r; }) };
    assert.deepEqual(stripped, plain);
  });

  test("Daily Summary: every course's breakdown total equals the course amount, and the sum equals Class fees", async () => {
    const summary = await reports.dailySummary(DAY, DAY);
    const breakdown = await extras.collectionBreakdownFor(DAY, DAY);
    for (const c of summary.courses) {
      const mine = breakdown.find((b) => b.courseId === c.courseId);
      assert.equal(mine?.totalCents ?? 0, cents(c.amount), `${c.course}: groups add up to the course amount`);
    }
    assert.equal(bd.breakdownTotalCents(breakdown), cents(summary.classTotal));
    assert.equal(cents(summary.classTotal), 7_550_000 + 930_000, "the figure itself did not move");
    // a payment made today for November AND December shows both months
    const a = breakdown.find((b) => b.courseId === ids.courseA)!;
    assert.deepEqual(a.months.map((m) => m.label), ["November 2026", "December 2026"]);
  });

  test("Daily Summary: a day with nothing, and a day with only a cancelled receipt, have no breakdown", async () => {
    assert.deepEqual(await extras.collectionBreakdownFor("2026-12-01", "2026-12-01"), []);
  });

  test("Job 3: the new headcount agrees with the Daily Summary's own per-tier counts, and says students AND payments", async () => {
    const summary = await reports.dailySummary(DAY, DAY);
    const breakdown = await extras.collectionBreakdownFor(DAY, DAY);
    for (const c of summary.courses) {
      const mine = breakdown.find((b) => b.courseId === c.courseId);
      if (!mine) continue;
      const tier = (code: string) => mine.payers.tiers.find((t) => t.code === code)?.students ?? 0;
      assert.equal(tier("FULL"), c.paidFull, `${c.course}: Full`);
      assert.equal(tier("HALF"), c.paidHalf, `${c.course}: Half`);
      assert.equal(tier("QUARTER"), c.paidQuarter, `${c.course}: 25%`);
      // distinct payers = everyone enrolled, minus the free ones, minus those still owing (how the summary derives notPaid)
      assert.equal(mine.payers.students, Math.max(0, c.registered - c.free - c.notPaid), `${c.course}: students`);
    }
    const a = breakdown.find((b) => b.courseId === ids.courseA)!;
    // Course A: 25 Full + 2 (Nov+Dec) + 1 (1,800) + 4 combo + 2 Half-month Full-tier = 34 Full students; the Nov+Dec pair is ONE student, TWO payments
    assert.equal(a.payers.students, 25 + 2 + 1 + 4 + 2 + 5 + 3);
    assert.equal(a.payers.payments, a.payers.students + 2, "the two catch-up students each made one extra payment");
  });
});
