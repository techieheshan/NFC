import { describe, test } from "node:test";
import assert from "node:assert/strict";

import type { QueuedMark, SyncOutcome } from "@/app/(app)/attendance/actions";
import type { OutboxItem } from "@/lib/offline-store";

import {
  BATCH_SIZE,
  SAVE_FAILED_MESSAGE,
  addSent,
  flushOutbox,
  plainReason,
  readCounters,
  removeFailed,
  saveMarkOrExplain,
  sendAgain,
  syncMessage,
  unsentAfterTrying,
  unsentBeforeSignOut,
  type DaySent,
  type OutboxStore,
} from "./outbox-logic";

/*
 * Build batch job 2: the offline outbox rules, run against an in-memory copy of the device's database.
 * "Reload" in these tests means a second reader of the SAME store: the data lives in the store, never in the
 * screen. The server is a function; it can answer, refuse, duplicate, or be unreachable.
 */

const TODAY = "2026-12-12";

function memoryStore(opts: { failAdd?: boolean } = {}) {
  const items = new Map<string, OutboxItem>();
  let sent: DaySent | null = null;
  const store: OutboxStore = {
    async add(i) {
      if (opts.failAdd) return false;
      items.set(i.clientRef, i);
      return true;
    },
    async readAll() {
      return [...items.values()].map((i) => ({ ...i }));
    },
    async drop(refs) {
      for (const r of refs) items.delete(r);
    },
    async markFailed(list, at) {
      for (const { clientRef, reason } of list) {
        const cur = items.get(clientRef);
        if (cur) items.set(clientRef, { ...cur, failed: { reason, at } });
      }
    },
    async clearFailed(refs) {
      for (const r of refs) {
        const cur = items.get(r);
        if (cur) {
          const { failed: _f, ...rest } = cur;
          void _f;
          items.set(r, rest);
        }
      }
    },
    async readSent() {
      return sent ? { ...sent } : null;
    },
    async writeSent(v) {
      sent = { ...v };
    },
  };
  return { store, items };
}

let n = 0;
const mark = (over: Partial<OutboxItem> = {}): OutboxItem => ({
  clientRef: `ref-${++n}`,
  studentId: 1,
  studentName: "Nimal Perera",
  courseId: 3,
  additionalClassId: null,
  course: "Bhadraji History 11",
  method: "NFC",
  date: TODAY,
  at: "14:20",
  queuedAt: 1,
  ...over,
});

const ok = (m: QueuedMark): SyncOutcome => ({ clientRef: m.clientRef, settled: true, status: "written" });
const dup = (m: QueuedMark): SyncOutcome => ({ clientRef: m.clientRef, settled: true, status: "duplicate", message: "Already marked at 14:05." });
const refuse = (m: QueuedMark, message: string): SyncOutcome => ({ clientRef: m.clientRef, settled: true, status: "rejected", message });

describe("mark offline, reload, mark again, reconnect and sync", () => {
  test("the whole story", async () => {
    const { store } = memoryStore();
    // offline: two marks are saved on the device
    assert.deepEqual(await saveMarkOrExplain(store, mark({ clientRef: "a" })), { saved: true });
    // a reload: a fresh reader of the same store sees the same mark
    assert.equal((await store.readAll()).length, 1);
    assert.deepEqual(await saveMarkOrExplain(store, mark({ clientRef: "b", studentId: 2 })), { saved: true });
    assert.deepEqual(await readCounters(store, TODAY), { markedHere: 2, sent: 0, waiting: 2, needsLook: 0 });

    // the connection is back
    const seen: string[][] = [];
    const r = await flushOutbox(store, async (items) => {
      seen.push(items.map((i) => i.clientRef));
      return items.map(ok);
    }, TODAY);
    assert.deepEqual(seen, [["a", "b"]]);
    assert.deepEqual({ w: r.written, d: r.duplicate, x: r.rejected, left: r.left, u: r.unreachable }, { w: 2, d: 0, x: 0, left: 0, u: false });
    assert.deepEqual(await readCounters(store, TODAY), { markedHere: 2, sent: 2, waiting: 0, needsLook: 0 });
    assert.equal(syncMessage(r), "Sent 2 marks.");
  });
});

describe("what leaves the outbox", () => {
  test("nothing leaves while the server cannot be reached, and a repeat sends the same items", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    const r = await flushOutbox(store, async () => {
      throw new Error("network down");
    }, TODAY);
    assert.equal(r.unreachable, true);
    assert.equal((await store.readAll()).length, 1);
    assert.equal(syncMessage(r), "Couldn't reach the server — marks are still waiting.");
    // the same item goes again
    const again = await flushOutbox(store, async (items) => items.map(ok), TODAY);
    assert.equal(again.written, 1);
    assert.equal((await store.readAll()).length, 0);
  });

  test("server says 'already on record': it settles, counts as sent, and is reported", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    await store.add(mark({ clientRef: "b" }));
    const r = await flushOutbox(store, async (items) => items.map((i) => (i.clientRef === "a" ? ok(i) : dup(i))), TODAY);
    assert.deepEqual({ w: r.written, d: r.duplicate, left: r.left }, { w: 1, d: 1, left: 0 });
    assert.equal((await readCounters(store, TODAY)).sent, 2);
    assert.equal(syncMessage(r), "Sent 2 marks, 1 already on record.");
  });

  test("a mark the server REJECTS becomes failed and STAYS, with the reason", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "good" }));
    await store.add(mark({ clientRef: "old", date: "2026-12-01" }));
    const r = await flushOutbox(
      store,
      async (items) => items.map((i) => (i.clientRef === "old" ? refuse(i, "Queued mark is too old to sync.") : ok(i))),
      TODAY,
      () => 99,
    );
    assert.equal(r.rejected, 1);
    const left = await store.readAll();
    assert.deepEqual(left.map((i) => i.clientRef), ["old"]);
    assert.deepEqual(left[0].failed, { reason: "Queued mark is too old to sync.", at: 99 });
    assert.equal(syncMessage(r), "Sent 1 mark, 1 needs a look.");
    // refused marks are counted as not sent: Marked here = Sent + Waiting
    assert.deepEqual(await readCounters(store, TODAY), { markedHere: 2, sent: 1, waiting: 1, needsLook: 1 });
  });

  test("a failed mark is not sent again by the next flush or by a timer", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "old" }));
    await flushOutbox(store, async (items) => items.map((i) => refuse(i, "Malformed queued mark.")), TODAY);
    let calls = 0;
    const r = await flushOutbox(store, async (items) => {
      calls++;
      return items.map(ok);
    }, TODAY);
    assert.equal(calls, 0);
    assert.equal(r.left, 0);
    assert.equal((await store.readAll()).length, 1);
  });

  test("unrelated outcomes are ignored: only the items we sent can change", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    await flushOutbox(store, async () => [{ clientRef: "stranger", settled: true, status: "written" }], TODAY);
    assert.deepEqual((await store.readAll()).map((i) => i.clientRef), ["a"]);
    assert.equal((await readCounters(store, TODAY)).sent, 0);
  });
});

describe("Send again and Remove", () => {
  test("Send again puts a failed mark back in the queue; a second refusal keeps it", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "x" }));
    await flushOutbox(store, async (items) => items.map((i) => refuse(i, "That class is not on this student's timetable for that day.")), TODAY);
    await sendAgain(store, ["x"]);
    assert.equal((await store.readAll())[0].failed, undefined);
    // the server now accepts it
    const r = await flushOutbox(store, async (items) => items.map(ok), TODAY);
    assert.equal(r.written, 1);
    assert.equal((await store.readAll()).length, 0);
  });

  test("Send again on a mark that is still refused keeps it failed", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "x" }));
    const refuseAll = async (items: QueuedMark[]) => items.map((i) => refuse(i, "Queued mark is too old to sync."));
    await flushOutbox(store, refuseAll, TODAY);
    await sendAgain(store, ["x"]);
    await flushOutbox(store, refuseAll, TODAY);
    assert.equal((await store.readAll())[0].failed?.reason, "Queued mark is too old to sync.");
  });

  test("Remove deletes a failed mark, and ONLY a failed one (a waiting mark cannot be removed this way)", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "waiting" }));
    await store.add(mark({ clientRef: "bad" }));
    await flushOutbox(store, async (items) => items.map((i) => (i.clientRef === "bad" ? refuse(i, "Malformed queued mark.") : { clientRef: i.clientRef, settled: false, status: "written" as const })), TODAY).catch(() => {});
    // make sure 'waiting' is still pending for the assertion below
    const all = await store.readAll();
    assert.ok(all.find((i) => i.clientRef === "bad")?.failed);
    await removeFailed(store, ["waiting", "bad"]);
    const left = (await store.readAll()).map((i) => i.clientRef);
    assert.deepEqual(left.includes("bad"), false);
    assert.deepEqual(left.includes("waiting"), true);
  });
});

describe("the 200-per-attempt limit continues with the rest at once", () => {
  test("450 waiting marks go out as 200 + 200 + 50 in one flush", async () => {
    const { store } = memoryStore();
    for (let i = 0; i < 450; i++) await store.add(mark({ clientRef: `m${i}` }));
    const sizes: number[] = [];
    const r = await flushOutbox(store, async (items) => {
      sizes.push(items.length);
      return items.map(ok);
    }, TODAY);
    assert.deepEqual(sizes, [BATCH_SIZE, BATCH_SIZE, 50]);
    assert.equal(r.written, 450);
    assert.equal((await readCounters(store, TODAY)).sent, 450);
  });

  test("a piece that fails stops the flush and keeps what was not confirmed", async () => {
    const { store } = memoryStore();
    for (let i = 0; i < 250; i++) await store.add(mark({ clientRef: `m${i}` }));
    let call = 0;
    const r = await flushOutbox(store, async (items) => {
      if (++call === 2) throw new Error("cut off");
      return items.map(ok);
    }, TODAY);
    assert.equal(r.unreachable, true);
    assert.equal(r.written, 200);
    assert.equal((await store.readAll()).length, 50);
  });

  test("a server that answers but settles nothing cannot make the flush loop forever", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    let calls = 0;
    const r = await flushOutbox(store, async () => {
      calls++;
      return [];
    }, TODAY);
    assert.equal(calls, 1);
    assert.equal(r.left, 1);
  });
});

describe("the counters", () => {
  test("Sent restarts on a new Colombo day; Waiting is whatever is still on the device", async () => {
    const { store } = memoryStore();
    await addSent(store, "2026-12-11", 7);
    assert.deepEqual(await readCounters(store, "2026-12-12"), { markedHere: 0, sent: 0, waiting: 0, needsLook: 0 });
    await addSent(store, "2026-12-12", 2);
    await store.add(mark({ clientRef: "w" }));
    assert.deepEqual(await readCounters(store, "2026-12-12"), { markedHere: 3, sent: 2, waiting: 1, needsLook: 0 });
    // yesterday's number is not carried into today
    await addSent(store, "2026-12-12", 1);
    assert.equal((await readCounters(store, "2026-12-12")).sent, 3);
  });

  test("an undone online mark takes one off Sent and never goes below zero", async () => {
    const { store } = memoryStore();
    await addSent(store, TODAY, 1);
    await addSent(store, TODAY, -1);
    await addSent(store, TODAY, -1);
    assert.equal((await readCounters(store, TODAY)).sent, 0);
  });
});

describe("a mark that cannot be saved on the device is not called queued", () => {
  test("honest message, nothing in the outbox", async () => {
    const { store } = memoryStore({ failAdd: true });
    const r = await saveMarkOrExplain(store, mark());
    assert.equal(r.saved, false);
    assert.equal((r as { message: string }).message, SAVE_FAILED_MESSAGE);
    assert.match(SAVE_FAILED_MESSAGE, /NOT recorded/);
    assert.equal((await store.readAll()).length, 0);
  });
  test("a store that throws is also reported as not saved", async () => {
    const { store } = memoryStore();
    store.add = async () => {
      throw new Error("quota");
    };
    assert.equal((await saveMarkOrExplain(store, mark())).saved, false);
  });
});

describe("plain reasons", () => {
  test("the three server texts become words staff can act on; anything else is shown as it came", () => {
    assert.match(plainReason("Queued mark is too old to sync."), /older than 7 days/);
    assert.match(plainReason("That class is not on this student's timetable for that day."), /not on the student's timetable/);
    assert.match(plainReason("Malformed queued mark."), /damaged/);
    assert.equal(plainReason("Something new."), "Something new.");
    assert.equal(plainReason(undefined), "The server refused this mark.");
  });
});

describe("sign out / switch user: how many marks are still unsent", () => {
  test("nothing on the device: 0, and the server is never asked", async () => {
    const { store } = memoryStore();
    let calls = 0;
    assert.equal(await unsentAfterTrying(store, async () => { calls++; return []; }, TODAY), 0);
    assert.equal(calls, 0);
  });
  test("waiting marks are sent first; if that works the answer is 0", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    assert.equal(await unsentAfterTrying(store, async (items) => items.map(ok), TODAY), 0);
  });
  test("offline: the marks are still there, so the warning counts them (and nothing is deleted)", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    await store.add(mark({ clientRef: "b" }));
    assert.equal(await unsentAfterTrying(store, async () => { throw new Error("offline"); }, TODAY), 2);
    assert.equal((await store.readAll()).length, 2);
  });
  test("refused marks count too, because they are still on the device", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    await store.add(mark({ clientRef: "b" }));
    const n = await unsentAfterTrying(store, async (items) => items.map((i) => (i.clientRef === "a" ? ok(i) : refuse(i, "Malformed queued mark."))), TODAY);
    assert.equal(n, 1);
    assert.equal((await store.readAll())[0].failed?.reason, "Malformed queued mark.");
  });
});

describe("the 30-second retry (fake timers)", () => {
  const timers = async () => {
    const { mock } = await import("node:test");
    mock.timers.enable({ apis: ["setInterval"] });
    return mock;
  };

  test("runs every 30 s while something is waiting, and not at all when nothing is", async () => {
    const mock = await timers();
    try {
      const { startRetryTimer, RETRY_EVERY_MS } = await import("./outbox-logic");
      assert.equal(RETRY_EVERY_MS, 30_000);
      let work = true;
      let runs = 0;
      const stop = startRetryTimer({ intervalMs: RETRY_EVERY_MS, hasWork: () => work, isVisible: () => true, run: async () => { runs++; } });
      mock.timers.tick(29_999);
      assert.equal(runs, 0);
      mock.timers.tick(1);
      assert.equal(runs, 1);
      await Promise.resolve();
      mock.timers.tick(30_000);
      assert.equal(runs, 2);
      work = false;
      await Promise.resolve();
      mock.timers.tick(90_000);
      assert.equal(runs, 2);
      stop();
      work = true;
      mock.timers.tick(90_000);
      assert.equal(runs, 2);
    } finally {
      mock.timers.reset();
    }
  });

  test("never overlaps: a slow attempt is not started again", async () => {
    const mock = await timers();
    try {
      const { startRetryTimer } = await import("./outbox-logic");
      let runs = 0;
      let release!: () => void;
      const stop = startRetryTimer({
        intervalMs: 30_000,
        hasWork: () => true,
        isVisible: () => true,
        run: () => new Promise<void>((res) => { runs++; release = res; }),
      });
      mock.timers.tick(30_000);
      mock.timers.tick(30_000);
      mock.timers.tick(30_000);
      assert.equal(runs, 1);
      release();
      await new Promise((r) => setImmediate(r));
      mock.timers.tick(30_000);
      assert.equal(runs, 2);
      stop();
    } finally {
      mock.timers.reset();
    }
  });

  test("a hidden page does not retry", async () => {
    const mock = await timers();
    try {
      const { startRetryTimer } = await import("./outbox-logic");
      let visible = false;
      let runs = 0;
      const stop = startRetryTimer({ intervalMs: 30_000, hasWork: () => true, isVisible: () => visible, run: async () => { runs++; } });
      mock.timers.tick(60_000);
      assert.equal(runs, 0);
      visible = true;
      mock.timers.tick(30_000);
      assert.equal(runs, 1);
      stop();
    } finally {
      mock.timers.reset();
    }
  });

  test("a retry that fails keeps every mark, and the next tick sends the same ones", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    let up = false;
    const send = async (items: QueuedMark[]) => {
      if (!up) throw new Error("down");
      return items.map(ok);
    };
    assert.equal((await flushOutbox(store, send, TODAY)).unreachable, true);
    assert.equal((await store.readAll()).length, 1);
    up = true;
    assert.equal((await flushOutbox(store, send, TODAY)).written, 1);
    assert.equal((await store.readAll()).length, 0);
  });
});

describe("Sign out always works: unsentBeforeSignOut (release candidate)", () => {
  test("marks still on the device are counted, offline or online, and nothing is deleted", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    assert.equal(await unsentBeforeSignOut(store, async () => { throw new Error("offline"); }, TODAY), 1);
    assert.equal(await unsentBeforeSignOut(store, async (items) => items.map(ok), TODAY), 0);
  });
  test("a stored-marks read that throws reads as 0: the normal sign out goes ahead", async () => {
    const { store } = memoryStore();
    const broken: typeof store = { ...store, readAll: async () => { throw new Error("IndexedDB unreadable"); } };
    assert.equal(await unsentBeforeSignOut(broken, async () => [], TODAY), 0);
  });
  test("a store that cannot even be opened (it throws at once, not inside a promise) reads as 0", async () => {
    const { store } = memoryStore();
    const dead: typeof store = { ...store, readAll: () => { throw new Error("no indexedDB"); } };
    assert.equal(await unsentBeforeSignOut(dead, async () => [], TODAY), 0);
  });
  test("a store that never answers does not hold sign out: after the limit it reads as 0", async () => {
    const { store } = memoryStore();
    const hung: typeof store = { ...store, readAll: () => new Promise(() => {}) };
    const t0 = Date.now();
    assert.equal(await unsentBeforeSignOut(hung, async () => [], TODAY, 30), 0);
    assert.ok(Date.now() - t0 < 1000);
  });
  test("a server that never answers does not hold sign out either, and the mark stays stored", async () => {
    const { store } = memoryStore();
    await store.add(mark({ clientRef: "a" }));
    assert.equal(await unsentBeforeSignOut(store, () => new Promise(() => {}), TODAY, 30), 0);
    assert.equal((await store.readAll()).length, 1);
  });
});
