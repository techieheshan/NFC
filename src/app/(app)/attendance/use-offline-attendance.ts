"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { candidateKey, matchCandidates, type ArrearsBadge } from "@/lib/attendance-match";
import { colomboNow } from "@/lib/colombo-time";
import {
  idbOutboxStore,
  readOutbox,
  readWorkingSet,
  saveWorkingSet,
  type CachedWorkingSet,
  type OutboxItem,
} from "@/lib/offline-store";
import {
  RETRY_EVERY_MS,
  addSent,
  failedOf,
  flushOutbox,
  pendingOf,
  readCounters,
  removeFailed,
  saveMarkOrExplain,
  sendAgain,
  startRetryTimer,
  syncMessage,
  type Counters,
} from "@/lib/outbox-logic";

import type {
  Method,
  QueuedMark,
  ScanResult,
  SyncOutcome,
  WorkingSet,
} from "./actions";

/** Browser connectivity, read as external state rather than synced in an effect. */
function subscribeOnline(cb: () => void) {
  window.addEventListener("online", cb);
  window.addEventListener("offline", cb);
  return () => {
    window.removeEventListener("online", cb);
    window.removeEventListener("offline", cb);
  };
}

export type OfflineState = {
  online: boolean;
  /** null while the cache is still being read, or if IndexedDB is unavailable. */
  cache: CachedWorkingSet | null;
  /** True when the cached set was built for a different Colombo day. */
  stale: boolean;
  queued: number;
  syncing: boolean;
  lastSyncMessage: string | null;
};

/**
 * The offline half of the attendance terminal.
 *
 * `navigator.onLine` is a hint, not a guarantee — it only says the interface
 * has a route, not that the server answers — so nothing here relies on it to
 * decide correctness. The screen tries the server first and falls back on a
 * failed call; onLine is used for the banner and for knowing when to retry.
 */
export function useOfflineAttendance(deps: {
  loadWorkingSet: () => Promise<WorkingSet>;
  syncMarks: (items: QueuedMark[]) => Promise<SyncOutcome[]>;
}) {
  const { loadWorkingSet, syncMarks } = deps;

  const online = useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );

  const [cache, setCache] = useState<CachedWorkingSet | null>(null);
  /**
   * Whether the SERVER actually answered last time we asked.
   *
   * `navigator.onLine` is not enough and is measurably wrong: under Chrome's
   * own offline emulation it stays true while every request fails, and a
   * terminal on a live Wi-Fi network with a dead router behaves the same way.
   * The banner follows this observed value, not the flag.
   */
  const [reachable, setReachable] = useState(true);
  const [outbox, setOutbox] = useState<OutboxItem[]>([]);
  const [syncing, setSyncing] = useState(false);
  /**
   * One flush at a time. Mount and the reconnect effect can both fire, and two
   * concurrent flushes are harmless to the DATA — clientRef makes the second a
   * no-op — but they race on the status message, so the terminal would report
   * "0 synced, 1 already on record" for a mark it had just written itself.
   */
  const flushing = useRef(false);
  const [lastSyncMessage, setLastSyncMessage] = useState<string | null>(null);

  const [counters, setCounters] = useState<Counters>({ markedHere: 0, sent: 0, waiting: 0, needsLook: 0 });

  const refreshOutbox = useCallback(async () => {
    setOutbox(await readOutbox());
    setCounters(await readCounters(idbOutboxStore, colomboNow().date));
  }, []);

  /** Pull a fresh working set. Only ever called when the server is reachable. */
  const refreshCache = useCallback(async () => {
    try {
      const set = await loadWorkingSet();
      await saveWorkingSet(set);
      setCache(set);
      setReachable(true);
    } catch {
      // Offline, or the session expired. The previous cache stays usable.
      setReachable(false);
    }
  }, [loadWorkingSet]);

  /**
   * Flush the outbox. An item is dropped ONLY when the server says it settled (written, or already on record).
   * A mark the server REFUSES is kept and flagged for a person (`failed`), and a server that cannot be reached
   * changes nothing — the next attempt sends the same items, and `clientRef` makes a repeat harmless. The rules
   * live in `outbox-logic.ts`, where they are tested without a browser.
   */
  const flush = useCallback(async () => {
    if (flushing.current) return;
    if (pendingOf(await readOutbox()).length === 0) return;

    flushing.current = true;
    setSyncing(true);
    try {
      const r = await flushOutbox(idbOutboxStore, syncMarks, colomboNow().date);
      setReachable(!r.unreachable);
      setLastSyncMessage(syncMessage(r));
    } finally {
      flushing.current = false;
      setSyncing(false);
      await refreshOutbox();
    }
  }, [syncMarks, refreshOutbox]);

  // First paint: read whatever the last session cached, then (if we can reach
  // the server) refresh it and drain anything the last session left queued.
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const stored = await readWorkingSet();
      if (!cancelled && stored) setCache(stored);
      await refreshOutbox();
      if (navigator.onLine) {
        await refreshCache();
        await flush();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [refreshCache, refreshOutbox, flush]);

  /**
   * RECONNECTED: top the cache up and drain the outbox.
   *
   * The first run is skipped, because the effect above already did this on
   * mount. Without the guard the terminal opens by running the same expensive
   * working-set query twice — and React runs server actions ONE AT A TIME, so
   * the first card tapped waits behind both of them. Measured on a slow
   * database: ~15s each, and a tap in that window answered nothing at all.
   */
  const settled = useRef(false);
  useEffect(() => {
    if (!settled.current) {
      settled.current = true;
      return;
    }
    if (!online) return;
    void (async () => {
      await refreshCache();
      await flush();
    })();
  }, [online, refreshCache, flush]);

  /**
   * Retry on a timer (build batch 2d). While this page is open: every 30 seconds when something is waiting to
   * go, and the moment the page becomes visible again — on top of the browser's "online" event above. A refused
   * mark is not waiting (it needs a person), so it never keeps the timer busy.
   */
  const pendingRef = useRef(0);
  const pendingNow = pendingOf(outbox).length;
  useEffect(() => {
    pendingRef.current = pendingNow;
  });
  useEffect(() => {
    const stop = startRetryTimer({
      intervalMs: RETRY_EVERY_MS,
      hasWork: () => pendingRef.current > 0,
      isVisible: () => document.visibilityState === "visible",
      run: flush,
    });
    const onVisible = () => {
      if (document.visibilityState === "visible" && pendingRef.current > 0) void flush();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stop();
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [flush]);

  const today = colomboNow().date;
  const stale = cache !== null && cache.date !== today;

  /** Write a mark to the outbox and report it as queued. */
  const queueOffline = useCallback(
    async (
      student: { id: number; name: string; school: string | null; cardNumber: string | null; photoUrl: string | null },
      candidate: Parameters<typeof candidateKey>[0] & { course: string },
      method: Method,
      clientRef: string,
      date: string,
      at: string,
      arrears: ArrearsBadge,
    ): Promise<ScanResult> => {
      const saved = await saveMarkOrExplain(idbOutboxStore, {
        clientRef,
        studentId: student.id,
        studentName: student.name,
        courseId: candidate.courseId,
        additionalClassId: candidate.additionalClassId,
        course: candidate.course,
        method,
        date,
        at,
        queuedAt: Date.now(),
      });
      // `queueMark` fails soft (private mode, a locked-down browser, a full disk). A mark that was NOT written to
      // this device must never be reported as "queued": say so, so the student is marked another way.
      if (!saved.saved) return { status: "offline-blocked", message: saved.message };
      await refreshOutbox();
      return {
        status: "queued",
        student,
        candidate: candidate as never,
        at,
        arrears,
      };
    },
    [refreshOutbox],
  );

  /**
   * Typeahead over the cached working set. The online search is a server
   * action, so without this the search box — the only input that works when
   * there is no card to tap — would go dead exactly when it is needed most.
   */
  const searchOffline = useCallback(
    (query: string) => {
      const q = query.trim().toLowerCase();
      if (!cache || q.length < 2) return [];
      return cache.students
        .filter(
          (s) =>
            s.name.toLowerCase().includes(q) ||
            (s.cardNumber ?? "").toLowerCase().includes(q) ||
            (s.school ?? "").toLowerCase().includes(q),
        )
        .slice(0, 10)
        .map((s) => ({
          id: s.id,
          name: s.name,
          school: s.school,
          cardNumber: s.cardNumber,
          photoUrl: null,
        }));
    },
    [cache],
  );

  /**
   * Resolve a scan with no network, against the cached working set and the
   * device clock. Returns the same ScanResult shape the server returns, plus
   * the offline-only outcomes.
   */
  const resolveOffline = useCallback(
    async (
      input: { cardUid?: string; cardNumber?: string; studentId?: number },
      method: Method,
      clientRef: string,
    ): Promise<ScanResult> => {
      if (!cache) {
        return {
          status: "offline-blocked",
          message:
            "No offline data on this device yet. Connect once so the day's classes can be cached.",
        };
      }
      if (cache.date !== colomboNow().date) {
        return {
          status: "offline-blocked",
          message: `Offline data is from ${cache.date}, not today. Reconnect to refresh before marking.`,
        };
      }

      const wantedUid = input.cardUid?.trim().replace(/[\s:-]/g, "").toUpperCase();
      const wantedNumber = input.cardNumber?.replace(/\s+/g, "");
      const student = cache.students.find(
        (s) =>
          (input.studentId !== undefined && s.id === input.studentId) ||
          (wantedUid !== undefined && s.cardUid === wantedUid) ||
          (wantedNumber !== undefined && s.cardNumber === wantedNumber),
      );
      // An unknown card is rejected offline exactly as it is online — it is
      // never queued on the hope that the server will recognise it.
      if (!student) return { status: "unknown" };

      const brief = {
        id: student.id,
        name: student.name,
        school: student.school,
        cardNumber: student.cardNumber,
        photoUrl: null,
      };

      // Marks queued on this device count as marked, so a second tap says
      // "already" instead of stacking a duplicate in the outbox.
      const queuedKeys = new Map(
        (await readOutbox())
          .filter((i) => i.studentId === student.id && i.date === cache.date)
          .map((i) => [candidateKey(i), i.at]),
      );

      const candidates = (cache.classes[student.id] ?? []).map((c) => ({
        ...c,
        markedAt: c.markedAt ?? queuedKeys.get(candidateKey(c)) ?? null,
      }));

      const now = colomboNow();
      const decision = matchCandidates(candidates, now.time);
      // Straight from the cache; the server computed it with `studentArrears`
      // at the last refresh. Grey when this student post-dates the cache.
      const arrears: ArrearsBadge =
        cache.arrears?.[student.id] ?? { status: "grey", label: "Unknown offline" };

      switch (decision.kind) {
        case "no-class":
          return { status: "no-class", student: brief, arrears };
        case "outside":
          return { status: "outside", student: brief, message: decision.message, arrears };
        case "already":
          return { status: "already", student: brief, candidate: decision.candidate, at: decision.at, arrears };
        case "confirm":
          return { status: "confirm", student: brief, candidate: decision.candidate, arrears };
        case "choose":
          return { status: "choose", student: brief, candidates: decision.candidates, arrears };
        case "mark":
          return queueOffline(brief, decision.candidate, method, clientRef, cache.date, now.time, arrears);
      }
    },
    [cache, queueOffline],
  );



  return {
    online,
    /** Online AND the server answered. This is what the UI should trust. */
    connected: online && reachable,
    setReachable,
    cache,
    stale,
    queued: outbox.length,
    /** Waiting to go (not refused). */
    pending: pendingOf(outbox).length,
    /** Refused by the server and kept for a person: shown under "Needs a look". */
    failedItems: failedOf(outbox),
    counters,
    syncing,
    lastSyncMessage,
    resolveOffline,
    searchOffline,
    queueOffline,
    flush,
    refreshCache,
    /** A person pressed "Send again" on refused marks: they join the queue and go out now. */
    sendFailedAgain: async (clientRefs: string[]) => {
      await sendAgain(idbOutboxStore, clientRefs);
      await refreshOutbox();
      await flush();
    },
    /** A person confirmed "Remove" on refused marks. Nothing else ever deletes a mark. */
    removeFailedMarks: async (clientRefs: string[]) => {
      await removeFailed(idbOutboxStore, clientRefs);
      setLastSyncMessage(null);
      await refreshOutbox();
    },
    /** The server confirmed a mark taken online (+1), or one was undone from the result panel (-1). */
    noteSent: async (n: number) => {
      await addSent(idbOutboxStore, colomboNow().date, n);
      await refreshOutbox();
    },
  };
}
