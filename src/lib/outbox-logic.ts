/**
 * The terminal's outbox rules, with the browser taken out so they can be tested.
 *
 * Build batch job 2 (offline guarantees). What this file promises, in one place:
 *
 *  - A mark leaves the outbox ONLY when the server has settled it: "written" or "already on record" (counted as
 *    SENT), or removed by a PERSON from the "Needs a look" list. Nothing else ever deletes a mark.
 *  - A mark the server REFUSES ("rejected": too old, not on the timetable, malformed) is KEPT, marked `failed`,
 *    with the server's reason. It is not retried by itself (it would only be refused again); a person presses
 *    "Send again" or "Remove".
 *  - A server that cannot be reached leaves everything exactly as it was. The next attempt sends the same items
 *    and the server de-duplicates on `clientRef` (AGENTS 21), so a repeat can never write a second row.
 *  - The counters: Marked here = Sent + Waiting. Waiting is everything still in the outbox (waiting to go AND
 *    needing a look); Sent is kept per Colombo day and starts again at 0 on a new day.
 */
import type { OutboxItem } from "@/lib/offline-store";
import type { QueuedMark, SyncOutcome } from "@/app/(app)/attendance/actions";

/** What the screen needs from the device's database. The browser implements it with IndexedDB; the tests with a Map. */
export interface OutboxStore {
  /** Save a new waiting mark. Resolves false when the device could not store it (never throws). */
  add(item: OutboxItem): Promise<boolean>;
  readAll(): Promise<OutboxItem[]>;
  drop(clientRefs: string[]): Promise<void>;
  /** Keep the item, flag it as refused with the server's reason. */
  markFailed(items: { clientRef: string; reason: string }[], at: number): Promise<void>;
  /** Clear the `failed` flag so the next attempt sends it again. */
  clearFailed(clientRefs: string[]): Promise<void>;
  readSent(): Promise<DaySent | null>;
  writeSent(value: DaySent): Promise<void>;
}

/** The server takes at most 200 per call (`syncMarks` slices); we send in pieces of exactly that. */
export const BATCH_SIZE = 200;

/** The timer retry of build batch 2d. */
export const RETRY_EVERY_MS = 30_000;

export type DaySent = { day: string; sent: number };

export type FlushResult = {
  written: number;
  duplicate: number;
  rejected: number;
  /** Still pending (not failed) after this attempt. */
  left: number;
  /** The server could not be reached (or answered with an error): nothing that was not confirmed was dropped. */
  unreachable: boolean;
};

export const isFailed = (i: OutboxItem) => i.failed !== undefined;
export const pendingOf = (items: OutboxItem[]) => items.filter((i) => !isFailed(i));
export const failedOf = (items: OutboxItem[]) => items.filter(isFailed);

const toQueued = (i: OutboxItem): QueuedMark => ({
  clientRef: i.clientRef,
  studentId: i.studentId,
  courseId: i.courseId,
  additionalClassId: i.additionalClassId,
  method: i.method,
  date: i.date,
});

export const SAVE_FAILED_MESSAGE =
  "This device could not save the mark, so it was NOT recorded. Write it down, or mark the student again when the connection is back.";

/** Queue a mark and say honestly whether it was saved: never "queued" for a mark that is not on the device. */
export async function saveMarkOrExplain(
  store: OutboxStore,
  item: OutboxItem,
): Promise<{ saved: true } | { saved: false; message: string }> {
  let ok = false;
  try {
    ok = await store.add(item);
  } catch {
    ok = false;
  }
  return ok ? { saved: true } : { saved: false, message: SAVE_FAILED_MESSAGE };
}

/** Add to today's Sent count; a stored count from another day starts again from 0. */
export async function addSent(store: OutboxStore, today: string, n: number): Promise<void> {
  if (n === 0) return;
  const cur = await store.readSent();
  // Negative only when a mark the server had confirmed is undone from the result panel.
  await store.writeSent({ day: today, sent: Math.max(0, (cur && cur.day === today ? cur.sent : 0) + n) });
}

/** Today's Sent count (0 when the stored one is from another day). */
export async function sentToday(store: OutboxStore, today: string): Promise<number> {
  const cur = await store.readSent();
  return cur && cur.day === today ? cur.sent : 0;
}

/**
 * Send everything that is waiting (not the failed ones), in pieces of BATCH_SIZE, and carry on with the rest right
 * away. `send` is the `syncMarks` server action.
 */
export async function flushOutbox(
  store: OutboxStore,
  send: (items: QueuedMark[]) => Promise<SyncOutcome[]>,
  today: string,
  now: () => number = Date.now,
): Promise<FlushResult> {
  const result: FlushResult = { written: 0, duplicate: 0, rejected: 0, left: 0, unreachable: false };
  // Items tried in THIS flush, so a server that answers but settles nothing cannot make us loop forever.
  const tried = new Set<string>();

  for (;;) {
    const waiting = pendingOf(await store.readAll()).filter((i) => !tried.has(i.clientRef));
    if (waiting.length === 0) break;
    const batch = waiting.slice(0, BATCH_SIZE);
    for (const i of batch) tried.add(i.clientRef);

    let outcomes: SyncOutcome[];
    try {
      outcomes = await send(batch.map(toQueued));
    } catch {
      result.unreachable = true;
      break;
    }

    const known = new Set(batch.map((i) => i.clientRef));
    const mine = outcomes.filter((o) => known.has(o.clientRef));
    const confirmed = mine.filter((o) => o.settled && o.status !== "rejected");
    const refused = mine.filter((o) => o.status === "rejected");

    // Sent first, then drop: if the page dies between the two, the item is sent again, the server says
    // "already on record" and the count goes up once more at worst; a mark is never lost.
    await addSent(store, today, confirmed.length);
    await store.drop(confirmed.map((o) => o.clientRef));
    await store.markFailed(
      refused.map((o) => ({ clientRef: o.clientRef, reason: o.message ?? "The server refused this mark." })),
      now(),
    );

    result.written += mine.filter((o) => o.status === "written").length;
    result.duplicate += mine.filter((o) => o.status === "duplicate").length;
    result.rejected += refused.length;
  }

  result.left = pendingOf(await store.readAll()).length;
  return result;
}

/** "Synced 3 marks, 1 already on record, 1 needs a look." */
export function syncMessage(r: FlushResult): string {
  if (r.unreachable) return "Couldn't reach the server — marks are still waiting.";
  const sent = r.written + r.duplicate;
  const parts = [`Sent ${sent} mark${sent === 1 ? "" : "s"}`];
  if (r.duplicate > 0) parts.push(`${r.duplicate} already on record`);
  if (r.rejected > 0) parts.push(`${r.rejected} need${r.rejected === 1 ? "s" : ""} a look`);
  return parts.join(", ") + ".";
}

/** The server's refusal, in words staff can act on. Unknown texts are shown as they came. */
export function plainReason(serverMessage: string | undefined): string {
  const m = (serverMessage ?? "").trim();
  if (/too old/i.test(m)) return "Too old to send: marks older than 7 days are refused. Check the register by hand, then remove it.";
  if (/not on this student's timetable/i.test(m)) return "This class is not on the student's timetable for that day (it may have been changed). Check, then remove it or send it again.";
  if (/malformed/i.test(m)) return "The mark is damaged and cannot be read. Remove it and mark the student again.";
  return m || "The server refused this mark.";
}

/** "Send again" and "Remove" only ever act on items that are failed. */
export async function sendAgain(store: OutboxStore, clientRefs: string[]): Promise<void> {
  const failed = new Set(failedOf(await store.readAll()).map((i) => i.clientRef));
  await store.clearFailed(clientRefs.filter((r) => failed.has(r)));
}

export async function removeFailed(store: OutboxStore, clientRefs: string[]): Promise<void> {
  const failed = new Set(failedOf(await store.readAll()).map((i) => i.clientRef));
  await store.drop(clientRefs.filter((r) => failed.has(r)));
}

export type Counters = { markedHere: number; sent: number; waiting: number; needsLook: number };

export async function readCounters(store: OutboxStore, today: string): Promise<Counters> {
  const items = await store.readAll();
  const sent = await sentToday(store, today);
  return { markedHere: sent + items.length, sent, waiting: items.length, needsLook: failedOf(items).length };
}

/**
 * The 30-second retry (build batch 2d). It asks `hasWork` first and does nothing when there is nothing to send,
 * the page is hidden, or an attempt is already running. Returns a stop function.
 */
export function startRetryTimer(opts: {
  intervalMs: number;
  hasWork: () => boolean;
  isVisible: () => boolean;
  run: () => Promise<void>;
}): () => void {
  let busy = false;
  const id = setInterval(() => {
    if (busy || !opts.isVisible() || !opts.hasWork()) return;
    busy = true;
    void opts.run().finally(() => {
      busy = false;
    });
  }, opts.intervalMs);
  return () => clearInterval(id);
}

/**
 * Before signing out or switching user: try to send what is waiting, then say how many marks are STILL on this
 * device (waiting, or refused and kept). 0 means it is safe to go. Never deletes anything.
 */
export async function unsentAfterTrying(
  store: OutboxStore,
  send: (items: QueuedMark[]) => Promise<SyncOutcome[]>,
  today: string,
): Promise<number> {
  try {
    if (pendingOf(await store.readAll()).length > 0) await flushOutbox(store, send, today);
  } catch {
    // Offline or cut off: nothing was dropped, whatever is left is still on the device.
  }
  try {
    return (await store.readAll()).length;
  } catch {
    return 0;
  }
}

/**
 * What Sign out asks before it goes: how many marks are still on this device, with a hard guarantee that it ANSWERS.
 * Sign out must always work, so nothing here may keep it from going: a stored-marks read that throws, a store that
 * cannot even be opened, or one that never answers (a blocked IndexedDB upgrade) all read as 0 — "nothing to warn about, go".
 * That is safe because nothing in this path ever deletes a mark: whatever is stored stays on the device either way.
 */
export async function unsentBeforeSignOut(
  store: OutboxStore,
  send: (items: QueuedMark[]) => Promise<SyncOutcome[]>,
  today: string,
  limitMs = 10_000,
): Promise<number> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const gone = new Promise<number>((resolve) => {
      timer = setTimeout(() => resolve(0), limitMs);
    });
    return await Promise.race([unsentAfterTrying(store, send, today), gone]);
  } catch {
    return 0;
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}
