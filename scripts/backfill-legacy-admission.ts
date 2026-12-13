// scripts/backfill-legacy-admission.ts
// -----------------------------------------------------------------------------
// One-time DATA FIX: mark students who paid admission in the OLD system as "admission paid" in Xenon.
//
// Xenon replaced an old system. Students copied from it paid admission long ago, but Xenon never recorded it, so
// the payment screen offers (and could charge) an admission fee again. This sets ONE column, Student.admissionPaid,
// to true for those students. It creates NO Payment row, no receipt and no income: that money was taken months ago
// and must never appear in today's Daily Summary, the income reports or any payslip.
//
// SAFE BY DEFAULT. Running it with no flags changes nothing:
//
//   npx tsx scripts/backfill-legacy-admission.ts                      DRY RUN: counts, creation-day table, suggested cutoff
//   npx tsx scripts/backfill-legacy-admission.ts --cutoff=2026-09-01  DRY RUN for a cutoff you choose; writes the id list
//   npx tsx scripts/backfill-legacy-admission.ts --apply --ids-file=evidence/legacy-admission-ids-<date>.txt \
//        --expect-host=<the database host you mean>                    WRITES, after you type the host again
//
// WHO IS "LEGACY". A student qualifies only when ALL of these hold:
//   1. admissionPaid is false;
//   2. the student has NO admission payment row at all (not even a cancelled one: a cancelled admission means staff
//      took it back on purpose, so that student is a real unpaid case, not a legacy one);
//   3. the student was created BEFORE the cutoff, the moment the last bulk import ended. Students registered at the
//      counter after go-live are legitimately unpaid until they pay and are never touched.
// The cutoff is never guessed silently: the dry run shows how many students were created per day and the minute-bursts
// that look like an import, and suggests the end of the last burst. YOU confirm the value; --apply takes it from the
// id file the dry run wrote.
//
// --apply: needs --ids-file (from the dry run), --expect-host (must equal the real database host), and the host typed
// again at a prompt. One transaction: every id is re-checked against the three rules above INSIDE the transaction and
// the number of rows changed must equal the number of ids in the file, otherwise everything rolls back. Idempotent: a
// student already marked no longer qualifies, so a second run finds nothing. It updates only "admissionPaid" (not
// updatedAt) and prints, and saves, the statement that undoes it.
//
// Never run this against production without the backup steps in docs/RUNBOOK-legacy-admission.md.
// -----------------------------------------------------------------------------

import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";

import { Prisma, PrismaClient } from "@prisma/client";

// ---- pure parts (tested without a database) ---------------------------------------------------------------------

export type Args = {
  apply: boolean;
  cutoff: string | null;
  idsFile: string | null;
  expectHost: string | null;
  burst: number;
};

export function parseArgs(argv: readonly string[]): Args | { error: string } {
  const args: Args = { apply: false, cutoff: null, idsFile: null, expectHost: null, burst: 10 };
  for (const a of argv) {
    if (a === "--apply") args.apply = true;
    else if (a.startsWith("--cutoff=")) args.cutoff = a.slice("--cutoff=".length);
    else if (a.startsWith("--ids-file=")) args.idsFile = a.slice("--ids-file=".length);
    else if (a.startsWith("--expect-host=")) args.expectHost = a.slice("--expect-host=".length);
    else if (a.startsWith("--burst=")) {
      const n = Number(a.slice("--burst=".length));
      if (!Number.isInteger(n) || n < 2) return { error: "--burst must be a whole number, 2 or more." };
      args.burst = n;
    } else return { error: `Unknown argument: ${a}` };
  }
  if (args.apply) {
    if (!args.idsFile) return { error: "--apply needs --ids-file=<the file the dry run wrote>." };
    if (!args.expectHost) return { error: "--apply needs --expect-host=<the database host you mean>." };
    if (args.cutoff) return { error: "--apply takes its cutoff from the id file; do not pass --cutoff with it." };
  }
  return args;
}

/** "2026-09-01" is the START of that day in Colombo (UTC+05:30); a full ISO instant is taken as written. */
export function parseCutoff(text: string): Date | null {
  const t = text.trim();
  const d = /^\d{4}-\d{2}-\d{2}$/.test(t) ? new Date(`${t}T00:00:00+05:30`) : /^\d{4}-\d{2}-\d{2}T/.test(t) ? new Date(t) : null;
  return d && !Number.isNaN(d.getTime()) ? d : null;
}

export type IdsFile = { host: string; cutoff: Date; count: number; ids: number[] };

export function formatIdsFile(o: { host: string; cutoff: Date; generatedAt: Date; ids: readonly number[] }): string {
  return [
    `# legacy-admission candidates. Written by the DRY RUN; --apply reads this file. Student ids only.`,
    `# generated: ${o.generatedAt.toISOString()}`,
    `# host: ${o.host}`,
    `# cutoff: ${o.cutoff.toISOString()}`,
    `# count: ${o.ids.length}`,
    ...o.ids.map(String),
    "",
  ].join("\n");
}

export function parseIdsFile(text: string): IdsFile | { error: string } {
  const header = (k: string) => new RegExp(`^# ${k}: (.+)$`, "m").exec(text)?.[1]?.trim();
  const host = header("host");
  const cutoff = parseCutoff(header("cutoff") ?? "");
  const count = Number(header("count"));
  const ids = text.split("\n").map((l) => l.trim()).filter((l) => l !== "" && !l.startsWith("#"));
  if (!host || !cutoff || !Number.isInteger(count)) return { error: "The id file is missing its host, cutoff or count header. Run the dry run again." };
  if (!ids.every((l) => /^\d+$/.test(l))) return { error: "The id file has a line that is not a student id." };
  const nums = ids.map(Number);
  if (new Set(nums).size !== nums.length) return { error: "The id file lists a student twice." };
  if (nums.length !== count) return { error: `The id file says ${count} students but lists ${nums.length}. It was edited; run the dry run again.` };
  return { host, cutoff, count, ids: nums };
}

export const rollbackSql = (ids: readonly number[]) =>
  `UPDATE "Student" SET "admissionPaid" = false WHERE "id" IN (${ids.join(", ")}) AND "admissionPaid" = true;`;

const colomboDay = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Colombo" }).format(d);

// ---- database parts ----------------------------------------------------------------------------------------------

type Db = Pick<PrismaClient, "$queryRaw" | "$executeRaw" | "$transaction">;

/** The three rules, as one WHERE. `$1` is the cutoff. */
const QUALIFIES = (cutoff: Date) => Prisma.sql`
  s."admissionPaid" = false
  AND s."createdAt" < ${cutoff}
  AND NOT EXISTS (SELECT 1 FROM "Payment" p WHERE p."studentId" = s."id" AND p."kind" = 'ADMISSION')`;

export async function findCandidates(db: Db, cutoff: Date): Promise<number[]> {
  const rows = await db.$queryRaw<{ id: number }[]>(Prisma.sql`SELECT s."id" FROM "Student" s WHERE ${QUALIFIES(cutoff)} ORDER BY s."id"`);
  return rows.map((r) => r.id);
}

export type Survey = {
  students: number;
  paidFlag: number;
  unpaid: number;
  unpaidWithAdmissionRow: number;
  /** Creation days of the UNPAID students without an admission row (Colombo), with how many each. */
  days: { day: string; count: number }[];
  /** Minutes in which at least `burst` students were created: what a bulk import looks like. */
  bursts: { minute: Date; count: number }[];
};

export async function survey(db: Db, burst: number): Promise<Survey> {
  const [t] = await db.$queryRaw<{ students: number; paid: number; unpaid: number; unpaid_with_row: number }[]>(Prisma.sql`
    SELECT count(*)::int AS students,
           count(*) FILTER (WHERE s."admissionPaid")::int AS paid,
           count(*) FILTER (WHERE NOT s."admissionPaid")::int AS unpaid,
           count(*) FILTER (WHERE NOT s."admissionPaid" AND EXISTS (SELECT 1 FROM "Payment" p WHERE p."studentId" = s."id" AND p."kind" = 'ADMISSION'))::int AS unpaid_with_row
    FROM "Student" s`);
  const dayRows = await db.$queryRaw<{ day: string; n: number }[]>(Prisma.sql`
    SELECT to_char(s."createdAt" AT TIME ZONE 'UTC' AT TIME ZONE 'Asia/Colombo', 'YYYY-MM-DD') AS day, count(*)::int AS n
    FROM "Student" s
    WHERE s."admissionPaid" = false AND NOT EXISTS (SELECT 1 FROM "Payment" p WHERE p."studentId" = s."id" AND p."kind" = 'ADMISSION')
    GROUP BY 1 ORDER BY 1`);
  const burstRows = await db.$queryRaw<{ minute: Date; n: number }[]>(Prisma.sql`
    SELECT date_trunc('minute', s."createdAt") AS minute, count(*)::int AS n FROM "Student" s
    GROUP BY 1 HAVING count(*) >= ${burst} ORDER BY 1`);
  return {
    students: t.students,
    paidFlag: t.paid,
    unpaid: t.unpaid,
    unpaidWithAdmissionRow: t.unpaid_with_row,
    days: dayRows.map((r) => ({ day: r.day, count: r.n })),
    bursts: burstRows.map((r) => ({ minute: r.minute, count: r.n })),
  };
}

/** The end (the next minute) of the LAST bulk-import minute, or null when nothing looks like an import. */
export function suggestCutoff(s: Pick<Survey, "bursts">): Date | null {
  const last = s.bursts[s.bursts.length - 1];
  return last ? new Date(last.minute.getTime() + 60_000) : null;
}

/**
 * A far Neon endpoint needs 3-5 s just to open a connection (measured from Asia to us-east-1), and Prisma's default
 * wait for a transaction to start is 2 s, so the dry run failed with "Unable to start a transaction in the given time".
 */
const CONNECT_WAIT = { timeout: 120_000, maxWait: 30_000 };

/**
 * Writes the flag for exactly `ids`, in ONE transaction. Every id is re-checked against the three rules INSIDE the transaction, and
 * the number of rows changed must equal the number of ids, or it throws and Postgres rolls everything back. Only "admissionPaid" is
 * set (not updatedAt). No Payment is read-for-write, created or touched.
 */
export async function applyBackfill(db: Db, ids: readonly number[], cutoff: Date): Promise<number> {
  if (ids.length === 0) throw new Error("Nothing to do: the id list is empty.");
  return db.$transaction(
    async (tx) => {
      const still = await tx.$queryRaw<{ id: number }[]>(
        Prisma.sql`SELECT s."id" FROM "Student" s WHERE s."id" IN (${Prisma.join([...ids])}) AND ${QUALIFIES(cutoff)}`,
      );
      if (still.length !== ids.length) {
        throw new Error(`${ids.length - still.length} of ${ids.length} students no longer qualify (changed since the dry run). Nothing was written. Run the dry run again.`);
      }
      const changed = await tx.$executeRaw(
        Prisma.sql`UPDATE "Student" s SET "admissionPaid" = true WHERE s."id" IN (${Prisma.join([...ids])}) AND ${QUALIFIES(cutoff)}`,
      );
      if (changed !== ids.length) throw new Error(`Changed ${changed} rows but expected ${ids.length}. Rolled back.`);
      return changed;
    },
    CONNECT_WAIT,
  );
}

// ---- the command -------------------------------------------------------------------------------------------------

export type Io = { out: (line: string) => void; ask: (question: string) => Promise<string>; evidenceDir: string; now: () => Date };

export async function run(db: Db, host: string, argv: readonly string[], io: Io): Promise<number> {
  const args = parseArgs(argv);
  if ("error" in args) {
    io.out(args.error);
    return 2;
  }
  io.out(`Database host: ${host}`);
  const today = colomboDay(io.now());

  if (!args.apply) {
    io.out("DRY RUN: nothing will be written.");
    const s = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      return survey(tx as unknown as Db, args.burst);
    }, CONNECT_WAIT);
    io.out(`Students: ${s.students}. Admission already marked paid: ${s.paidFlag}. Marked unpaid: ${s.unpaid} (of which ${s.unpaidWithAdmissionRow} have an admission payment row, e.g. a cancelled one: never touched).`);
    io.out(`Unpaid students with no admission row, by the day they were created (Colombo):`);
    for (const d of s.days) io.out(`  ${d.day}  ${d.count}`);
    io.out(`Minutes in which ${args.burst} or more students were created (what a bulk import looks like):`);
    for (const b of s.bursts) io.out(`  ${b.minute.toISOString()}  ${b.count}`);
    if (s.bursts.length === 0) io.out("  none");

    const suggested = suggestCutoff(s);
    const cutoff = args.cutoff ? parseCutoff(args.cutoff) : suggested;
    if (args.cutoff && !cutoff) {
      io.out("--cutoff must be a day (2026-09-01, the start of that day in Colombo) or a full ISO time.");
      return 2;
    }
    if (!cutoff) {
      io.out("No import burst found and no --cutoff given. Choose a cutoff yourself and run again with --cutoff=YYYY-MM-DD.");
      return 1;
    }
    io.out(`${args.cutoff ? "Cutoff you gave" : "Suggested cutoff (end of the last import burst)"}: ${cutoff.toISOString()}`);
    const ids = await db.$transaction(async (tx) => {
      await tx.$executeRaw`SET TRANSACTION READ ONLY`;
      return findCandidates(tx as unknown as Db, cutoff);
    }, CONNECT_WAIT);
    io.out(`Students that would be marked "admission paid": ${ids.length}`);
    mkdirSync(io.evidenceDir, { recursive: true });
    const file = `${io.evidenceDir}/legacy-admission-ids-${today}.txt`;
    writeFileSync(file, formatIdsFile({ host, cutoff, generatedAt: io.now(), ids }));
    io.out(`Student ids written to ${file} (ids only, no names). Check the cutoff, then to apply:`);
    io.out(`  npx tsx scripts/backfill-legacy-admission.ts --apply --ids-file=${file} --expect-host=${host}`);
    return 0;
  }

  // --apply
  if (args.expectHost !== host) {
    io.out(`REFUSED: this connects to host "${host}" but --expect-host says "${args.expectHost}". Nothing was written.`);
    return 3;
  }
  const parsed = parseIdsFile(readFileSync(args.idsFile!, "utf8"));
  if ("error" in parsed) {
    io.out(`REFUSED: ${parsed.error}`);
    return 3;
  }
  if (parsed.host !== host) {
    io.out(`REFUSED: the id file was made against host "${parsed.host}", not "${host}". Run the dry run against this database. Nothing was written.`);
    return 3;
  }
  if (parsed.count === 0) {
    io.out("Nothing to do: the id file lists no students.");
    return 0;
  }
  io.out(`About to mark ${parsed.count} students as admission paid on ${host} (cutoff ${parsed.cutoff.toISOString()}). No payment or income is created.`);
  const typed = (await io.ask(`Type the database host (${host}) to confirm: `)).trim();
  if (typed !== host) {
    io.out("REFUSED: what you typed is not the host. Nothing was written.");
    return 3;
  }
  const changed = await applyBackfill(db, parsed.ids, parsed.cutoff);
  io.out(`DONE. ${changed} students marked as admission paid (expected ${parsed.count}).`);
  const rb = rollbackSql(parsed.ids);
  mkdirSync(io.evidenceDir, { recursive: true });
  const rbFile = `${io.evidenceDir}/legacy-admission-rollback-${today}.sql`;
  writeFileSync(rbFile, `-- Undoes ONLY this run. Keep it until the change is confirmed good.\n${rb}\n`);
  io.out(`Statement that undoes it (also saved to ${rbFile}):`);
  io.out(rb.length > 600 ? `${rb.slice(0, 600)} ... (full statement in the file)` : rb);
  return 0;
}

// ---- entry point: only when run directly, never when imported by a test ----------------------------------------

async function main() {
  const connectionString = process.env.DIRECT_URL ?? process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("Neither DIRECT_URL nor DATABASE_URL is set.");
    process.exit(2);
  }
  const { PrismaPg } = await import("@prisma/adapter-pg");
  const host = new URL(connectionString).hostname;
  const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  try {
    const code = await run(db, host, process.argv.slice(2), {
      out: (l) => console.log(l),
      ask: (q) => rl.question(q),
      evidenceDir: "evidence",
      now: () => new Date(),
    });
    process.exitCode = code;
  } catch (e) {
    console.error(`FAILED: ${e instanceof Error ? e.message : String(e)}`);
    process.exitCode = 1;
  } finally {
    rl.close();
    await db.$disconnect();
  }
}

if (process.argv[1] && /backfill-legacy-admission\.[cm]?[jt]s$/.test(process.argv[1])) void main();
