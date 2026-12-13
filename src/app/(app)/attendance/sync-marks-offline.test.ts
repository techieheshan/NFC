import { dbSkip, enrol, freezeClock, makeCourse, makeStudent, makeTeacher, openTestDatabase, seedWorld, unfreezeClock, type TestDatabase, type World } from "@/test-support/test-db";
import { setSession } from "@/test-support/server-stubs";

import { after, before, describe, test } from "node:test";
import assert from "node:assert/strict";

import type { PrismaClient } from "@prisma/client";

import type { OutboxItem } from "@/lib/offline-store";
import { flushOutbox, plainReason, readCounters, type DaySent, type OutboxStore } from "@/lib/outbox-logic";

/*
 * Build batch job 2: the REAL syncMarks server action, driven by the outbox rules.
 * Frozen at Sat 12 Dec 2026, 2:20 PM Colombo. What this pins:
 *   - a refused mark comes back "rejected" with the server's own words, and those words are the ones the
 *     "Needs a look" list turns into plain English (plainReason);
 *   - run through flushOutbox, the refused mark is KEPT as failed and nothing is written for it;
 *   - "already on record" settles and counts as sent; the same clientRef twice writes one row.
 */

const NOW = "2026-12-12T08:50:00Z"; // Saturday 14:20 Colombo
const TODAY = "2026-12-12";

let db: PrismaClient;
let handle: TestDatabase;
let w: World;
let actions: typeof import("./actions");
let courseId: number;
let otherCourseId: number;
let studentId: number;

function memoryStore() {
  const items = new Map<string, OutboxItem>();
  let sent: DaySent | null = null;
  const store: OutboxStore = {
    add: async (i) => (items.set(i.clientRef, i), true),
    readAll: async () => [...items.values()].map((i) => ({ ...i })),
    drop: async (refs) => void refs.forEach((r) => items.delete(r)),
    markFailed: async (list, at) => {
      for (const { clientRef, reason } of list) {
        const cur = items.get(clientRef);
        if (cur) items.set(clientRef, { ...cur, failed: { reason, at } });
      }
    },
    clearFailed: async (refs) => {
      for (const r of refs) {
        const cur = items.get(r);
        if (cur) delete (cur as { failed?: unknown }).failed;
      }
    },
    readSent: async () => sent,
    writeSent: async (v) => void (sent = v),
  };
  return store;
}

const item = (clientRef: string, over: Partial<OutboxItem> = {}): OutboxItem => ({
  clientRef,
  studentId,
  studentName: "Student",
  courseId,
  additionalClassId: null,
  course: "Course",
  method: "NFC",
  date: TODAY,
  at: "14:20",
  queuedAt: 1,
  ...over,
});

describe("syncMarks with the offline outbox rules", { skip: dbSkip }, () => {
  before(async () => {
    handle = await openTestDatabase();
    freezeClock(NOW);
    ({ db } = await import("@/lib/db"));
    actions = await import("./actions");
    w = await seedWorld(db);
    const teacher = await makeTeacher(db);
    const course = await makeCourse(db, w, { teacherId: teacher.id, fee: "2000" });
    const other = await makeCourse(db, w, { teacherId: teacher.id, fee: "1000" });
    courseId = course.id;
    otherCourseId = other.id;
    await db.schedule.create({ data: { courseId, dayOfWeek: "SAT", startTime: "14:00", endTime: "16:00" } });
    studentId = (await makeStudent(db)).id;
    await enrol(db, { studentId, courseId, tierId: w.tiers.FULL.id, since: "2026-08-05T06:00:00Z" });
    setSession("STAFF", w.staff.id);
  });
  after(async () => {
    unfreezeClock();
    await db?.$disconnect();
    await handle?.drop();
  });

  test("a valid queued mark is written once; the same clientRef again is 'already on record' and writes nothing", async () => {
    const store = memoryStore();
    await store.add(item("sync-ref-aaaa"));
    const r1 = await flushOutbox(store, actions.syncMarks, TODAY);
    assert.equal(r1.written, 1);
    assert.equal(await db.attendance.count({ where: { clientRef: "sync-ref-aaaa" } }), 1);
    // the terminal lost the reply and sends it again
    await store.add(item("sync-ref-aaaa"));
    const r2 = await flushOutbox(store, actions.syncMarks, TODAY);
    assert.equal(r2.duplicate, 1);
    assert.equal(await db.attendance.count({ where: { clientRef: "sync-ref-aaaa" } }), 1);
    assert.deepEqual(await readCounters(store, TODAY), { markedHere: 2, sent: 2, waiting: 0, needsLook: 0 });
  });

  test("the same student and class marked by another terminal first: 'already on record', settled", async () => {
    const s2 = (await makeStudent(db)).id;
    await enrol(db, { studentId: s2, courseId, tierId: w.tiers.FULL.id, since: "2026-08-05T06:00:00Z" });
    await db.attendance.create({ data: { studentId: s2, courseId, date: new Date(`${TODAY}T00:00:00Z`), method: "NFC", markedById: w.staff.id, clientRef: "other-terminal-ref" } });
    const store = memoryStore();
    await store.add(item("sync-ref-bbbb", { studentId: s2 }));
    const r = await flushOutbox(store, actions.syncMarks, TODAY);
    assert.equal(r.duplicate, 1);
    assert.equal((await store.readAll()).length, 0);
    assert.equal(await db.attendance.count({ where: { studentId: s2, courseId, date: new Date(`${TODAY}T00:00:00Z`) } }), 1);
  });

  test("too old, not on the timetable, malformed: all REJECTED, none written, all KEPT as failed with a plain reason", async () => {
    const store = memoryStore();
    await store.add(item("old-ref-0001", { date: "2026-12-01" })); // 11 days old
    await store.add(item("wrong-class-ref", { courseId: otherCourseId })); // not enrolled, not scheduled
    await store.add(item("bad-ref-0001", { studentId: -5 }));
    const r = await flushOutbox(store, actions.syncMarks, TODAY, () => 42);
    assert.equal(r.rejected, 3);
    assert.equal(r.left, 0);
    const kept = await store.readAll();
    assert.equal(kept.length, 3);
    for (const k of kept) assert.ok(k.failed, `${k.clientRef} must be flagged failed`);
    const reason = (ref: string) => kept.find((k) => k.clientRef === ref)!.failed!.reason;
    assert.match(plainReason(reason("old-ref-0001")), /older than 7 days/);
    assert.match(plainReason(reason("wrong-class-ref")), /not on the student's timetable/);
    assert.match(plainReason(reason("bad-ref-0001")), /damaged/);
    for (const ref of ["old-ref-0001", "wrong-class-ref", "bad-ref-0001"]) assert.equal(await db.attendance.count({ where: { clientRef: ref } }), 0);
    assert.deepEqual(await readCounters(store, TODAY), { markedHere: 3, sent: 0, waiting: 3, needsLook: 3 });
  });

  test("a refused mark is not sent again by the next flush (it needs a person)", async () => {
    const store = memoryStore();
    await store.add(item("old-ref-0002", { date: "2026-12-01" }));
    await flushOutbox(store, actions.syncMarks, TODAY);
    let calls = 0;
    await flushOutbox(store, async (items) => (calls++, actions.syncMarks(items)), TODAY);
    assert.equal(calls, 0);
  });
});
