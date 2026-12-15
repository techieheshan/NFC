import { dbSkip, freezeClock, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { renderToStaticMarkup } from "react-dom/server";
import type { PrismaClient } from "@prisma/client";

import { colomboDateValue } from "@/lib/colombo-time";
import { setupRowsFor } from "@/lib/setup-hub";
import { changesFor, reportFor } from "@/lib/staff-advance";

/*
 * Staff advances are ADMIN only. A refusal is proven by what comes back (AGENTS 30): the name and the reason are simply
 * absent for a STAFF login, the totals are the same as the admin's, and nothing stored is changed.
 */

const NOW = "2026-11-16T06:00:00Z";
const TODAY = "2026-11-16";
const SECRET_WHO = "Quietname Perera";
const SECRET_WHY = "quiet-reason-for-advance";
const leaks = (value: unknown) => {
  const s = typeof value === "string" ? value : JSON.stringify(value);
  return s.includes(SECRET_WHO) || s.includes(SECRET_WHY) || /staff advance/i.test(s);
};

describe("staff advances are admin only", { skip: dbSkip }, () => {
  let db: PrismaClient;
  let handle: TestDatabase;
  let w: World;
  let staffPersonId: number;
  let E: typeof import("@/app/(app)/expenses/actions");

  const admin = () => setSession("ADMIN", w.admin.id);
  const staff = () => setSession("STAFF", w.staff.id);
  const form = (o: Record<string, string>) => {
    const f = new FormData();
    for (const [k, v] of Object.entries(o)) f.set(k, v);
    return f;
  };
  const render = async (load: Promise<{ default: unknown }>, props: Record<string, unknown>) => {
    const P = (await load).default as (a: Record<string, unknown>) => Promise<React.ReactElement>;
    return renderToStaticMarkup(await P(props));
  };

  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    E = await import("@/app/(app)/expenses/actions");
    w = await seedWorld(db);
    staffPersonId = (await db.staff.create({ data: { name: SECRET_WHO } })).id;
    const xenon =
      (await db.expenseType.findUnique({ where: { code: "XENON" } })) ?? (await db.expenseType.create({ data: { code: "XENON", label: "Xenon" } }));
    const base = { expenseTypeId: xenon.id, date: colomboDateValue(TODAY), recordedById: w.admin.id, authorizedById: w.admin.id };
    await db.expense.create({ data: { ...base, amount: "500.00", reason: "printer paper" } });
    await db.expense.create({ data: { ...base, amount: "800.00", reason: SECRET_WHY, isStaffAdvance: true, staffId: staffPersonId } });
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("the expense list and the advances report: admin sees it, staff is sent nothing about it", async () => {
    admin();
    assert.equal((await E.listExpenses()).length, 2);
    assert.equal((await E.listStaffAdvances()).grandTotal, "800.00");
    staff();
    const rows = await E.listExpenses();
    assert.deepEqual(rows.map((r) => r.amount), ["500.00"]);
    assert.equal(leaks(rows), false);
    assert.equal((await E.listExpenses({ person: `s${staffPersonId}` })).length, 0);
    assert.deepEqual(await E.listStaffAdvances(), { rows: [], totals: [], grandTotal: "0.00" });
  });

  test("staff cannot record one, and the refusal writes nothing (not even as an ordinary expense)", async () => {
    staff();
    const before = await db.expense.count();
    const r = await E.createXenonExpense(
      { ok: false },
      form({ date: TODAY, amount: "100", reason: "x", authorizedById: w.admin.id, isStaffAdvance: "on", staffId: String(staffPersonId) }),
    );
    assert.equal(r.ok, false);
    assert.equal(r.error, "Only an admin can record a staff advance.");
    assert.equal(await db.expense.count(), before);
  });

  test("a STAFF login from User Roles can be given an advance: one staff record, linked once", async () => {
    const login = await db.user.create({ data: { username: "counter-nimal", passwordHash: "x", role: "STAFF" } });
    const send = (staffId: string) =>
      E.createXenonExpense({ ok: false }, form({ date: "2026-11-10", amount: "100", reason: "x", authorizedById: w.admin.id, isStaffAdvance: "on", staffId }));
    const counts = async () => [await db.staff.count(), await db.expense.count()];
    const start = await counts();

    staff();
    assert.equal((await send(`u:${login.id}`)).ok, false);
    admin();
    const boss = await db.user.findFirstOrThrow({ where: { role: "ADMIN" } });
    assert.equal((await send(`u:${boss.id}`)).ok, false, "not a STAFF login");
    assert.deepEqual(await counts(), start, "a refusal writes nothing");

    assert.equal((await send(`u:${login.id}`)).ok, true);
    assert.equal((await send(`u:${login.id}`)).ok, true, "a page still offering the login uses the same record");
    assert.deepEqual(await counts(), [start[0] + 1, start[1] + 2]);
    const linked = await db.user.findUniqueOrThrow({ where: { id: login.id }, include: { staff: { include: { advances: true } } } });
    assert.equal(linked.staff?.name, "counter-nimal");
    assert.equal(linked.staff?.advances.length, 2);
    // tidy up, so the totals the other tests expect are untouched
    await db.expense.deleteMany({ where: { staffId: linked.staffId } });
  });

  test("Daily Summary: the same money for both, the name and reason for the admin only", async () => {
    const { loadDayBundle, loadRangeBundle } = await import("@/app/(app)/daily-summary/bundle");
    const { loadDailySummary } = await import("@/app/(app)/daily-summary/actions");
    admin();
    const a = await loadDayBundle(TODAY);
    assert.equal(leaks(a.report), true);
    staff();
    for (const report of [(await loadDayBundle(TODAY)).report, (await loadRangeBundle(TODAY, TODAY)).report, await loadDailySummary(TODAY, TODAY)]) {
      assert.equal(leaks(report), false);
      assert.deepEqual(report.deductions, a.report.deductions);
      assert.equal(report.net, a.report.net);
      assert.deepEqual(report.deductionLines.map((d) => d.amount).sort(), ["500.00", "800.00"]);
    }
  });

  test("a day saved by staff stores the full truth, and staff are still not shown it", async () => {
    const S = await import("@/app/(app)/daily-summary/saved-actions");
    const { loadDayBundle } = await import("@/app/(app)/daily-summary/bundle");
    staff();
    const b = await loadDayBundle(TODAY);
    const cents = (v: string) => Math.round(Number(v) * 100);
    const saved = await S.saveDay({
      mode: "save", date: TODAY, baseVersion: 0, bringForward: "2000", bank: [], doneById: w.staff.id,
      seen: { collected: cents(b.report.totalCollected), deductions: cents(b.report.deductions.total) },
    });
    assert.equal(saved.ok, true, JSON.stringify(saved));
    assert.equal(leaks((await db.dailySummaryVersion.findFirstOrThrow()).snapshot), true, "what is stored is untouched");
    const forStaff = await S.loadSavedDay(TODAY);
    assert.ok(forStaff.saved);
    assert.equal(leaks(forStaff), false);
    assert.equal(forStaff.saved.snapshot.report.deductions.total, "1300.00");
    admin();
    assert.equal(leaks(await S.loadSavedDay(TODAY)), true);
  });

  test("the screens: Expenses and Month-end show a staff login nothing about it", async () => {
    const pages = [
      [import("@/app/(app)/expenses/page"), { searchParams: Promise.resolve({ tab: "staff" }) }],
      [import("@/app/(app)/expenses/page"), { searchParams: Promise.resolve({}) }],
      [import("@/app/(app)/reports/monthly-income/page"), { searchParams: Promise.resolve({ month: "2026-11" }) }],
    ] as const;
    for (const [load, props] of pages) {
      staff();
      assert.equal(leaks(await render(load, props)), false);
      admin();
      assert.equal(leaks(await render(load, props)), true);
    }
  });

  test("Setup offers the staff advances row to an admin only", () => {
    assert.ok(setupRowsFor("ADMIN", 1).some((r) => r.href === "/expenses?tab=staff" && r.adminOnly));
    assert.ok(!setupRowsFor("STAFF", 1).some((r) => r.href === "/expenses?tab=staff"));
  });
});

test("an old change log gives a staff login no deduction wording", () => {
  const items = [{ t: "resaved" as const, by: "A", diffs: [
    { label: `Deduction: ${SECRET_WHY} (${SECRET_WHO})`, saved: "none", live: "1 × 800.00" },
    { label: "Deduction of 800.00 on 2026-11-16: wording or names", saved: SECRET_WHY, live: SECRET_WHO },
    { label: "Deductions", saved: "500.00", live: "1,300.00" },
  ] }];
  assert.equal(leaks(changesFor("STAFF", items)), false);
  assert.match(JSON.stringify(changesFor("STAFF", items)), /1,300\.00/);
  assert.equal(changesFor("ADMIN", items), items);
  const report = { deductionLines: [{ date: TODAY, kind: "XENON" as const, person: SECRET_WHO, reason: SECRET_WHY, authorizedBy: "B", isStaffAdvance: true, amount: "1.00" }] };
  assert.equal(leaks(reportFor("STAFF", reportFor("STAFF", report))), false);
});
