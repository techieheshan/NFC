import "@/test-support/server-stubs";
import { dbSkip, freezeClock, makeCourse, makeTeacher, enrol, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import type { PrismaClient } from "@prisma/client";

import * as script from "../../scripts/backfill-legacy-admission";

/*
 * Job 5: the legacy-admission data fix. Runs the REAL script functions against a throw-away local database. What is proven:
 * only legacy students flip (unpaid, no admission row at all, created before the cutoff); a recent unpaid student, one whose
 * admission was paid then cancelled, and one already paid are untouched; no Payment row is created or changed, so the Daily
 * Summary, the payslips and the income report are identical before and after; a dry run writes nothing; every refusal writes
 * nothing; a count mismatch rolls everything back; a second run changes nothing; the printed rollback restores the flags.
 */

const NOW = "2026-12-12T07:00:00Z";
const HOST = "db.example.test";
let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let reports: typeof import("@/lib/reports");
let payslips: typeof import("@/lib/payslips");
let ids: Record<string, number>;
let dir: string;
let lines: string[];
let answer: string;

const io = () => ({ out: (l: string) => void lines.push(l), ask: async () => answer, evidenceDir: dir, now: () => new Date(NOW) });
const flag = async (id: number) => (await db.student.findUniqueOrThrow({ where: { id } })).admissionPaid;
const idFile = () => join(dir, "legacy-admission-ids-2026-12-12.txt");
let n = 0;
const mk = (name: string, createdAt: string, o: { admissionPaid?: boolean } = {}) =>
  db.student.create({ data: { name, cardNumber: `LEG-${++n}`, admissionPaid: o.admissionPaid ?? false, createdAt: new Date(createdAt) } });

describe("legacy admission backfill", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    reports = await import("@/lib/reports");
    payslips = await import("@/lib/payslips");
    w = await seedWorld(db);
    dir = mkdtempSync(join(tmpdir(), "legacy-"));

    // The import: 12 students in ONE minute (a burst), long ago. Two of them also have a class payment today.
    const imported: number[] = [];
    for (let i = 0; i < 12; i++) imported.push((await mk(`Imported ${i}`, "2026-08-20T04:10:" + String(10 + i).padStart(2, "0") + "Z")).id);
    const afterGoLive = await mk("Registered at the counter", "2026-11-03T05:00:00Z"); // recent, legitimately unpaid
    const cancelled = await mk("Admission cancelled", "2026-08-20T04:10:30Z"); // old BUT staff cancelled their admission on purpose
    const paid = await mk("Paid at the counter", "2026-09-05T05:00:00Z", { admissionPaid: true });
    const markedNoRow = await mk("Flag already true, no row", "2026-08-20T04:10:40Z", { admissionPaid: true });

    const teacher = await makeTeacher(db, "Legacy T");
    const course = await makeCourse(db, w, { teacherId: teacher.id, fee: "2000", share: "25.00", name: "Legacy Course" });
    for (const s of [imported[0], imported[1], afterGoLive.id]) await enrol(db, { studentId: s, courseId: course.id, tierId: w.tiers.FULL.id, since: "2026-08-21T00:00:00Z" });
    const at = new Date(NOW);
    const pay = (studentId: number, data: object) => db.payment.create({ data: { studentId, takenById: w.admin.id, paidAt: at, transactionRef: `ref-${studentId}-${Math.random()}`, ...data } as never });
    for (const s of [imported[0], imported[1]]) await pay(s, { kind: "CLASS", courseId: course.id, billingYear: 2026, billingMonth: 12, feeTierId: w.tiers.FULL.id, amount: "2000.00", instituteSharePercentApplied: "25.00" });
    await pay(paid.id, { kind: "ADMISSION", amount: "1500.00" });
    await pay(cancelled.id, { kind: "ADMISSION", amount: "1500.00", cancelled: true, cancelledAt: at, cancelledById: w.admin.id, cancelReason: "taken back" });
    ids = { imported0: imported[0], imported1: imported[1], imported11: imported[11], afterGoLive: afterGoLive.id, cancelled: cancelled.id, paid: paid.id, markedNoRow: markedNoRow.id };
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  const figures = async () => ({
    day: await reports.dailySummary("2026-12-12", "2026-12-12"),
    slips: await payslips.buildPayslips({ year: 2026, month: 12, includeInstitute: true }),
    payments: await db.payment.findMany({ orderBy: { id: "asc" } }),
  });

  test("a dry run changes nothing, suggests the end of the import burst, and lists only legacy students (ids only)", async () => {
    lines = [];
    const before = await db.student.findMany({ orderBy: { id: "asc" } });
    const code = await script.run(db, HOST, [], io());
    assert.equal(code, 0);
    assert.deepEqual(await db.student.findMany({ orderBy: { id: "asc" } }), before, "not one student changed");
    const text = lines.join("\n");
    assert.match(text, /Suggested cutoff \(end of the last import burst\): 2026-08-20T04:11:00\.000Z/);
    const file = script.parseIdsFile(readFileSync(idFile(), "utf8"));
    assert.ok(!("error" in file));
    // the 12 imported students qualify; the counter-registered, the cancelled-admission one and both paid ones do not
    assert.equal(file.count, 12);
    assert.ok(file.ids.includes(ids.imported0) && file.ids.includes(ids.imported11));
    for (const no of [ids.afterGoLive, ids.cancelled, ids.paid]) assert.ok(!file.ids.includes(no), `student ${no} must not be listed`);
    assert.ok(!/name|Imported/i.test(readFileSync(idFile(), "utf8").replace(/^#.*$/gm, "")), "ids only, no names");
    assert.match(text, /of which 1 have an admission payment row/);
  });

  test("--apply refuses without the right host, the right typed host, or an intact id file; each writes nothing", async () => {
    const before = await db.student.findMany({ orderBy: { id: "asc" } });
    const attempt = async (argv: string[], typed = HOST) => { lines = []; answer = typed; return script.run(db, HOST, argv, io()); };
    assert.equal(await attempt(["--apply", `--ids-file=${idFile()}`, "--expect-host=other.host"]), 3);
    assert.equal(await attempt(["--apply", `--ids-file=${idFile()}`, `--expect-host=${HOST}`], "wrong.host"), 3);
    assert.equal(await attempt(["--apply", `--expect-host=${HOST}`]), 2, "--ids-file is required");
    assert.equal(await attempt(["--apply", `--ids-file=${idFile()}`, `--expect-host=${HOST}`, "--cutoff=2026-09-01"]), 2);
    const good = readFileSync(idFile(), "utf8");
    writeFileSync(idFile(), good.replace(/^# count: .*$/m, "# count: 13"));
    assert.equal(await attempt(["--apply", `--ids-file=${idFile()}`, `--expect-host=${HOST}`]), 3, "an edited file is refused");
    writeFileSync(idFile(), good.replace(/^# host: .*$/m, "# host: other.host"));
    assert.equal(await attempt(["--apply", `--ids-file=${idFile()}`, `--expect-host=${HOST}`]), 3, "a file made against another database is refused");
    writeFileSync(idFile(), good);
    assert.deepEqual(await db.student.findMany({ orderBy: { id: "asc" } }), before);
  });

  test("a list with one student who does not qualify rolls EVERYTHING back", async () => {
    const file = script.parseIdsFile(readFileSync(idFile(), "utf8")) as script.IdsFile;
    await assert.rejects(() => script.applyBackfill(db, [...file.ids, ids.afterGoLive], file.cutoff), /no longer qualify/);
    assert.equal(await flag(ids.imported0), false);
    assert.equal(await flag(ids.afterGoLive), false);
  });

  test("apply flips exactly the dry-run list, creates no Payment, and no report figure moves", async () => {
    const before = await figures();
    const updatedAtBefore = (await db.student.findUniqueOrThrow({ where: { id: ids.imported0 } })).updatedAt;
    lines = [];
    answer = HOST;
    const code = await script.run(db, HOST, ["--apply", `--ids-file=${idFile()}`, `--expect-host=${HOST}`], io());
    assert.equal(code, 0);
    assert.match(lines.join("\n"), /DONE\. 12 students marked as admission paid \(expected 12\)\./);
    for (const id of [ids.imported0, ids.imported1, ids.imported11]) assert.equal(await flag(id), true);
    assert.equal(await flag(ids.afterGoLive), false, "the recent counter student stays unpaid");
    assert.equal(await flag(ids.cancelled), false, "a cancelled admission stays unpaid");
    assert.equal((await db.student.findUniqueOrThrow({ where: { id: ids.imported0 } })).updatedAt.getTime(), updatedAtBefore.getTime(), "only the flag changed");
    const after = await figures();
    assert.deepEqual(after.payments, before.payments, "zero new or changed Payment rows");
    assert.deepEqual(after.day, before.day, "Daily Summary identical");
    assert.deepEqual(after.slips, before.slips, "payslips and roll-up identical");
  });

  test("a second run finds nothing, and re-applying the old file changes nothing", async () => {
    lines = [];
    assert.equal(await script.run(db, HOST, [], io()), 0);
    assert.match(lines.join("\n"), /Students that would be marked "admission paid": 0/);
    const old = script.parseIdsFile(readFileSync(idFile(), "utf8")) as script.IdsFile;
    assert.equal(old.count, 0, "the dry run rewrote the file with nothing in it");
    lines = [];
    assert.equal(await script.run(db, HOST, ["--apply", `--ids-file=${idFile()}`, `--expect-host=${HOST}`], io()), 0);
    assert.match(lines.join("\n"), /Nothing to do/);
  });

  test("the printed rollback restores the flags", async () => {
    const file = readFileSync(join(dir, "legacy-admission-rollback-2026-12-12.sql"), "utf8");
    const stmt = file.split("\n").find((l) => l.startsWith("UPDATE"))!;
    assert.ok(stmt.includes(`${ids.imported0}`) && !stmt.includes(`, ${ids.paid})`) && !stmt.includes(`(${ids.paid},`));
    await db.$executeRawUnsafe(stmt);
    for (const id of [ids.imported0, ids.imported1, ids.imported11]) assert.equal(await flag(id), false);
    assert.equal(await flag(ids.paid), true, "a student paid at the counter is not touched by the rollback");
    assert.equal(await flag(ids.markedNoRow), true);
  });

  test("pure parts: arguments, cutoff day in Colombo, the id file round trip", () => {
    assert.deepEqual(script.parseArgs(["--cutoff=2026-09-01"]), { apply: false, cutoff: "2026-09-01", idsFile: null, expectHost: null, burst: 10 });
    assert.ok("error" in script.parseArgs(["--nope"]));
    assert.ok("error" in script.parseArgs(["--burst=1"]));
    assert.equal(script.parseCutoff("2026-09-01")!.toISOString(), "2026-08-31T18:30:00.000Z");
    assert.equal(script.parseCutoff("not a date"), null);
    assert.equal(script.parseCutoff("2026-13-45"), null);
    const text = script.formatIdsFile({ host: "h", cutoff: new Date("2026-09-01T00:00:00Z"), generatedAt: new Date(NOW), ids: [3, 5] });
    assert.deepEqual(script.parseIdsFile(text), { host: "h", cutoff: new Date("2026-09-01T00:00:00Z"), count: 2, ids: [3, 5] });
    assert.ok("error" in script.parseIdsFile(text + "7\n"));
    assert.ok("error" in script.parseIdsFile(text.replace("5", "3")));
  });
});
