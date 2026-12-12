import "server-only";

import type { Prisma } from "@prisma/client";

import { colomboNow, colomboRangeUtc } from "@/lib/colombo-time";
import { courseDisplayName } from "@/lib/course-name";
import { db } from "@/lib/db";
import {
  loadTransaction,
  monthLabel,
  paymentSelect,
  toTransaction,
  transactionKey,
  type TransactionSummary,
} from "@/lib/receipts";

/**
 * "Last 10 receipts" and the receipt search for the new payment screens. READ-ONLY: every
 * statement here is a SELECT, and nothing here prices, groups or prints anything itself.
 *
 * A receipt is a TRANSACTION (see receipts.ts), and one receipt may be many rows — an
 * admission, a smart card and a three-month catch-up are one document. So "the latest 10" can
 * never be "the latest 10 rows". The rule here:
 *
 *   1. Walk the payments newest first, in pages, collecting the distinct transaction KEYS
 *      (`transactionKey`: `ref:<uuid>`, or `pay:<id>` for a legacy row with no ref) until
 *      there are enough. Only ids and refs are read at this step, and the walk never filters
 *      on `transactionRef: null` — that would match every un-backfilled row (AGENTS rule 18).
 *   2. Hand each key to the existing `loadTransaction`, which reads EVERY row of that
 *      transaction (cancelled ones too) and builds the same TransactionSummary the Receipts
 *      page lists and the reprint prints. Nothing is re-derived here, so the list, the
 *      Receipts page and a reprint cannot disagree about a total, a line or a number.
 *
 * Callers apply their own role guard (the page does, with `requirePaymentNewPage`).
 *
 * The page itself no longer opens on "the last 10": it opens on one DAY of receipts (today, or the
 * latest day that has any) in pages of RECEIPT_PAGE — see `receiptsForDefaultDay` below. The same
 * rule holds there: a receipt is never cut by a page, and nothing is "N rows, then grouped".
 */

export const LAST_RECEIPTS = 10;
export const SEARCH_RECEIPTS = 20;
/** Rows read per step of the newest-first walk. */
const PAGE = 200;
/** Receipts per page of the day list ("Show more" fetches the next page). */
export const RECEIPT_PAGE = 30;

export type ReceiptList = {
  receipts: TransactionSummary[];
  /** True when more receipts exist than were returned — the page says so. */
  more: boolean;
};

/**
 * The receipt number a query asks for: `XN-1493`, `xn1493`, `xn 1493` or `1493`. Anything else
 * (a name, a card number such as `0186-0002-2000`) is not a receipt number.
 */
export function parseReceiptNumber(raw: string): number | null {
  const m = /^\s*(?:xn\s*-?\s*)?(\d{1,9})\s*$/i.exec(raw);
  if (!m) return null;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

/** Distinct transaction keys, newest first, up to `limit`. */
async function newestKeys(where: Prisma.PaymentWhereInput, limit: number): Promise<string[]> {
  const keys: string[] = [];
  const seen = new Set<string>();
  for (let skip = 0; keys.length < limit; skip += PAGE) {
    const rows = await db.payment.findMany({
      where,
      select: { id: true, transactionRef: true },
      // paidAt is one instant per checkout, so a receipt sits together; id breaks ties.
      orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      skip,
      take: PAGE,
    });
    for (const row of rows) {
      const key = transactionKey(row);
      if (seen.has(key)) continue;
      seen.add(key);
      keys.push(key);
      if (keys.length === limit) break;
    }
    if (rows.length < PAGE) break;
  }
  return keys;
}

/** The complete receipts for these keys, in the same order. */
async function loadAll(keys: string[], preloaded: Map<string, TransactionSummary> = new Map()) {
  const loaded = await Promise.all(keys.map((key) => preloaded.get(key) ?? loadTransaction(key)));
  return loaded.filter((t): t is TransactionSummary => t !== null);
}

/** The 10 most recent receipts, newest first — cancelled ones included, with their chip. */
export async function lastReceipts(): Promise<ReceiptList> {
  const keys = await newestKeys({}, LAST_RECEIPTS + 1);
  return { receipts: await loadAll(keys.slice(0, LAST_RECEIPTS)), more: keys.length > LAST_RECEIPTS };
}

/**
 * The receipt whose NUMBER is `n`. `XN-n` names a receipt only when `n` is the LOWEST payment id
 * of its transaction: the id of a middle row is a payment, not a receipt number, and matches
 * nothing. A legacy row with no ref is a transaction of one, so it is its own lowest id.
 */
export async function receiptByNumber(n: number): Promise<TransactionSummary | null> {
  const row = await db.payment.findUnique({ where: { id: n }, select: { id: true, transactionRef: true } });
  if (!row) return null;
  const transaction = await loadTransaction(transactionKey(row));
  return transaction && Math.min(...transaction.paymentIds) === n ? transaction : null;
}

export type ReceiptSearch = ReceiptList & {
  /** The query was too short to search with; nothing was read. */
  tooShort: boolean;
};

/**
 * The keys a search finds, newest first (a receipt-number match first), and the receipt a number
 * search already loaded so it is not read twice. Nothing is loaded for a too-short query.
 */
async function searchKeys(raw: string) {
  const q = raw.trim();
  const number = parseReceiptNumber(q);
  const preloaded = new Map<string, TransactionSummary>();
  const keys: string[] = [];
  if (q.length < 2 && number === null) return { keys, preloaded, tooShort: true };

  if (number !== null) {
    const hit = await receiptByNumber(number);
    if (hit) {
      preloaded.set(hit.key, hit);
      keys.push(hit.key);
    }
  }
  if (q.length >= 2) {
    const found = await newestKeys(
      {
        student: {
          OR: [
            { cardNumber: { contains: q, mode: "insensitive" } },
            { name: { contains: q, mode: "insensitive" } },
          ],
        },
      },
      SEARCH_RECEIPTS + 1,
    );
    for (const key of found) if (!keys.includes(key)) keys.push(key);
  }
  return { keys, preloaded, tooShort: false };
}

/**
 * Search by student name, card number or receipt number, newest first, at most SEARCH_RECEIPTS.
 * A name or card fragment needs 2 characters (as the Receipts page does); a receipt number may
 * be a single digit, because `XN-5` is exact rather than a scan. A receipt-number match comes
 * first, then the student matches.
 */
export async function searchReceipts(raw: string): Promise<ReceiptSearch> {
  const { keys, preloaded, tooShort } = await searchKeys(raw);
  if (tooShort) return { receipts: [], more: false, tooShort: true };
  return {
    receipts: await loadAll(keys.slice(0, SEARCH_RECEIPTS), preloaded),
    more: keys.length > SEARCH_RECEIPTS,
    tooShort: false,
  };
}

// ---- the day list: tiles ------------------------------------------------------------------------

/**
 * One payment line of a tile, short enough for 360 px: `Oct 2026 · ICT 2027 Theory · Full`. The
 * tier is the REAL name from the FeeTier table (never a hard-coded list). `mode` is the month mode
 * (Half month / No charge); the tile draws it as a chip with a word, so colour is never the only signal.
 */
export type TileLine = { text: string; mode: "HALF" | "NO_CHARGE" | null };

/** A receipt as the day list shows it: the usual summary (number, total, who, when) plus its tile lines. */
export type ReceiptTile = TransactionSummary & { tiles: TileLine[] };

/** Where the next page of a day starts: strictly after this row in the newest-first order. */
export type ReceiptCursor = { paidAt: string; id: number };

const tileSelect = { ...paymentSelect, feeTier: { select: { label: true } } } as const;
type TileRow = Awaited<ReturnType<typeof db.payment.findMany<{ select: typeof tileSelect }>>>[number];

/** The tile line of one payment row. Pure. */
export function tileLineFor(row: Pick<TileRow, "kind" | "billingYear" | "billingMonth" | "chargeMode" | "feeTier" | "course">): TileLine {
  if (row.kind === "ADMISSION") return { text: "Admission", mode: null };
  if (row.kind === "SMART_CARD") return { text: "Smart card", mode: null };
  const parts: string[] = [];
  if (row.billingYear !== null && row.billingMonth !== null) parts.push(monthLabel(row.billingYear, row.billingMonth));
  parts.push(row.course ? courseDisplayName(row.course) : "Class fee");
  if (row.feeTier) parts.push(row.feeTier.label);
  return { text: parts.join(" · "), mode: row.chargeMode === "HALF" ? "HALF" : row.chargeMode === "NO_CHARGE" ? "NO_CHARGE" : null };
}

/**
 * The COMPLETE receipts for these keys, in the same order, in ONE query: every row of each
 * transaction (cancelled rows too), grouped by the existing `toTransaction`, so a total, a number
 * or a line here is exactly what the Receipts page and a reprint give. A legacy row with no ref is
 * read by its own id — never by `transactionRef: null` alone, which matches every un-backfilled row.
 */
export async function loadReceiptTiles(keys: string[]): Promise<ReceiptTile[]> {
  const refs: string[] = [];
  const legacyIds: number[] = [];
  for (const key of keys) {
    const at = key.indexOf(":");
    const value = key.slice(at + 1);
    if (key.slice(0, at) === "ref") refs.push(value);
    else if (key.slice(0, at) === "pay" && Number.isSafeInteger(Number(value))) legacyIds.push(Number(value));
  }
  const or: Prisma.PaymentWhereInput[] = [];
  if (refs.length > 0) or.push({ transactionRef: { in: refs } });
  if (legacyIds.length > 0) or.push({ id: { in: legacyIds }, transactionRef: null });
  if (or.length === 0) return [];

  const rows = await db.payment.findMany({ where: { OR: or }, select: tileSelect });
  const buckets = new Map<string, TileRow[]>();
  for (const row of rows) {
    const key = transactionKey(row);
    const list = buckets.get(key) ?? [];
    list.push(row);
    buckets.set(key, list);
  }
  return keys.flatMap((key) => {
    const list = buckets.get(key);
    if (!list) return [];
    const sorted = [...list].sort((a, b) => a.id - b.id);
    return [{ ...toTransaction(sorted), tiles: sorted.map(tileLineFor) }];
  });
}

/** Search results as tiles (same rules and caps as `searchReceipts`). */
export async function searchReceiptTiles(raw: string): Promise<{ receipts: ReceiptTile[]; more: boolean; tooShort: boolean }> {
  const { keys, tooShort } = await searchKeys(raw);
  if (tooShort) return { receipts: [], more: false, tooShort: true };
  return { receipts: await loadReceiptTiles(keys.slice(0, SEARCH_RECEIPTS)), more: keys.length > SEARCH_RECEIPTS, tooShort: false };
}

// ---- the day list: which day, which page --------------------------------------------------------

/** A real calendar day "YYYY-MM-DD" in 2000..2100, else null (junk never reaches a query). */
export function parseDay(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (y < 2000 || y > 2100) return null;
  const at = new Date(Date.UTC(y, mo - 1, d));
  return at.getUTCFullYear() === y && at.getUTCMonth() === mo - 1 && at.getUTCDate() === d ? raw : null;
}

/** A cursor that came back from the browser, checked; anything else is null. */
export function parseCursor(raw: unknown): ReceiptCursor | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { paidAt, id } = raw as Record<string, unknown>;
  if (typeof paidAt !== "string" || typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return null;
  const at = new Date(paidAt);
  return Number.isNaN(at.getTime()) || at.toISOString() !== paidAt ? null : { paidAt, id };
}

const WEEKDAYS = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", weekday: "short" });
const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-12-11" → "Fri 11 Dec 2026" (calendar arithmetic only, so no time zone can move the day). */
export function dayWithWeekday(day: string): string {
  const [y, m, d] = day.split("-").map(Number);
  return `${WEEKDAYS.format(new Date(Date.UTC(y, m - 1, d)))} ${d} ${MONTH_SHORT[m - 1]} ${y}`;
}

/** What the list says it is showing: "Today", or the day it fell back to and why. */
export function dayTitle(day: string, today: string): string {
  return day === today ? "Today" : `${dayWithWeekday(day)} — no payments today`;
}

/**
 * One page of the DAY's receipts: the next RECEIPT_PAGE distinct transactions, newest first, from
 * the Colombo day `day` (midnight to midnight), strictly after `cursor`.
 *
 * Only ids, refs and times are read while collecting keys. The walk stops at the first row of the
 * (limit + 1)th receipt, so a receipt of many lines is never cut by a page boundary: its rows are
 * consecutive, and the whole receipt is then read by key. `next` is where the following page starts.
 */
async function dayKeys(day: string, cursor: ReceiptCursor | undefined, limit: number) {
  const range = colomboRangeUtc(day, day);
  const keys: string[] = [];
  const seen = new Set<string>();
  let from: Date | undefined = cursor ? new Date(cursor.paidAt) : undefined;
  let fromId = cursor?.id;
  let last: ReceiptCursor | null = cursor ?? null;
  for (;;) {
    const rows = await db.payment.findMany({
      where: {
        AND: [
          { paidAt: range },
          from && fromId !== undefined ? { OR: [{ paidAt: { lt: from } }, { paidAt: from, id: { lt: fromId } }] } : {},
        ],
      },
      select: { id: true, transactionRef: true, paidAt: true },
      orderBy: [{ paidAt: "desc" }, { id: "desc" }],
      take: PAGE,
    });
    for (const row of rows) {
      const key = transactionKey(row);
      if (!seen.has(key)) {
        if (keys.length === limit) return { keys, next: last };
        seen.add(key);
        keys.push(key);
      }
      last = { paidAt: row.paidAt.toISOString(), id: row.id };
    }
    if (rows.length < PAGE) return { keys, next: null };
    from = rows[rows.length - 1].paidAt;
    fromId = rows[rows.length - 1].id;
  }
}

export type ReceiptDayPage = { receipts: ReceiptTile[]; next: ReceiptCursor | null };

/** One page of one day's receipts (the page's "Show more" asks for the following one). */
export async function receiptsForDay(day: string, cursor?: ReceiptCursor): Promise<ReceiptDayPage> {
  const { keys, next } = await dayKeys(day, cursor, RECEIPT_PAGE);
  return { receipts: await loadReceiptTiles(keys), next };
}

/** The Colombo day of the newest payment there is, or null for a database with none. */
export async function latestReceiptDay(): Promise<string | null> {
  const row = await db.payment.findFirst({ orderBy: [{ paidAt: "desc" }, { id: "desc" }], select: { paidAt: true } });
  return row ? colomboNow(row.paidAt).date : null;
}

/**
 * What the receipts page opens on: every receipt taken TODAY; and when there are none, the most
 * recent day that has any (the page says so in its heading). `day` is null only when there is no
 * receipt at all.
 */
export async function receiptsForDefaultDay(today: string): Promise<ReceiptDayPage & { day: string | null }> {
  const first = await receiptsForDay(today);
  if (first.receipts.length > 0) return { day: today, ...first };
  const latest = await latestReceiptDay();
  if (!latest) return { day: null, receipts: [], next: null };
  return { day: latest, ...(await receiptsForDay(latest)) };
}
