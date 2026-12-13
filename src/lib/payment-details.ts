/**
 * Reports › Payment details — the shaping, the range rules and the CSV. PURE: no database, no browser.
 *
 * This is the one-off `payments-report/make-report.cjs` script moved into the app, line for line where it
 * counts: the same row shaping, the same day totals, the same tier table, the same CSV. The database read
 * (`payment-details-query.ts`) only adds `paidAt` bounds so the index is used; `payment-details.test.ts` proves
 * the shaping equals a verbatim copy of the script's, and the build batch report shows the script and the app
 * run on the same data giving the same CSV.
 *
 * AGENTS rules this follows:
 *  - 23: "what came in" is by `paidAt` (the Colombo day a payment was taken), never billing month;
 *  - 18: a receipt is a transaction. Rows of one receipt share `transactionRef`; the number printed on the
 *    receipt (XN-n) is the LOWEST payment id of the transaction; a legacy row with no ref stands alone;
 *  - a cancelled row is shown but never counted, and nothing is filtered by `chargeMode` with "not";
 *  - money is integer cents here, never a float sum.
 * The card UID is never read or printed: a student with no card number but a registered UID reads "UID card".
 */

import { daysBetween, parseRealDate, shiftDay } from "@/lib/daily-summary-dates";

/** One payment row as the database read returns it (see payment-details-query.ts). */
export type RawPaymentRow = {
  id: number;
  kind: "CLASS" | "ADMISSION" | "SMART_CARD";
  amount: string;
  by: number | null;
  bm: number | null;
  cm: string | null;
  cancelled: boolean;
  cancel_reason: string | null;
  tref: string | null;
  ref_min: number | null;
  /** Colombo day, "YYYY-MM-DD". */
  d: string;
  /** Colombo time, "HH:mm". */
  t: string;
  student: string;
  card: string | null;
  has_uid: boolean;
  cname: string | null;
  glabel: string | null;
  slabel: string | null;
  ctlabel: string | null;
  tname: string | null;
  tier: string | null;
  tcode: string | null;
  taken_by: string | null;
};

export type PaymentRec = {
  id: number;
  kind: RawPaymentRow["kind"];
  d: string;
  t: string;
  cents: number;
  receipt: string;
  group: string;
  card: string;
  student: string;
  forWhat: string;
  month: string;
  tier: string;
  tcode: string;
  mode: string | null;
  cancelled: boolean;
  cancelReason: string | null;
  takenBy: string;
};

export type DayStats = {
  total: number;
  cls: number;
  adm: number;
  card: number;
  rows: number;
  receipts: number;
  canc: number;
  cancAmt: number;
};

export type TierRow = { label: string; n: number; c: number };

export type PaymentDetails = {
  from: string;
  to: string;
  days: { d: string; list: PaymentRec[]; st: DayStats }[];
  grand: DayStats;
  maxDay: number;
  tiers: TierRow[];
  recs: PaymentRec[];
};

// ---------------------------------------------------------------------------------------------------------------
// The range rules
// ---------------------------------------------------------------------------------------------------------------

/** The screen and the print page show at most this many days; a longer range gets a plain message. */
export const MAX_SCREEN_DAYS = 31;
/** The CSV may cover a whole year (366 days, leap years included). */
export const MAX_CSV_DAYS = 366;

export const RANGE_TOO_LONG = "Range too long, choose 31 days or less.";
export const CSV_RANGE_TOO_LONG = "Range too long for a CSV, choose 366 days or less.";

export type RangeResult =
  | { ok: true; from: string; to: string; days: number }
  | { ok: false; reason: "too-long" | "bad"; from: string; to: string; days: number };

const MONTH_PARAM = /^(\d{4})-(\d{2})$/;

/** "2026-11" → its first and last day, or null when it is not a real month in 2000..2100. */
export function monthRange(value: unknown): { from: string; to: string } | null {
  if (typeof value !== "string") return null;
  const m = MONTH_PARAM.exec(value);
  if (!m) return null;
  const from = parseRealDate(`${m[1]}-${m[2]}-01`);
  if (!from) return null;
  const next = Number(m[2]) === 12 ? `${Number(m[1]) + 1}-01-01` : `${m[1]}-${String(Number(m[2]) + 1).padStart(2, "0")}-01`;
  return { from, to: shiftDay(next, -1) };
}

/** Monday of the week that contains `date` (a week is Monday to Sunday). */
export function weekStart(date: string): string {
  const dow = new Date(`${date}T00:00:00.000Z`).getUTCDay(); // 0 = Sunday
  return shiftDay(date, -((dow + 6) % 7));
}

/**
 * What the address asked for → one validated range. `month=2026-11` wins; else `from` and `to` (a reversed pair is
 * swapped); else THIS month so far. Junk is ignored, never an error: a bad value falls back to the default. The
 * returned `ok: false` only ever means the range is longer than `maxDays`.
 */
export function resolvePaymentRange(
  params: { month?: unknown; from?: unknown; to?: unknown },
  today: string,
  maxDays: number = MAX_SCREEN_DAYS,
): RangeResult {
  let from: string;
  let to: string;
  const month = monthRange(params.month);
  if (month) {
    ({ from, to } = month);
  } else {
    const a = parseRealDate(params.from);
    const b = parseRealDate(params.to);
    if (a && b) {
      from = a <= b ? a : b;
      to = a <= b ? b : a;
    } else if (a || b) {
      from = to = (a ?? b)!;
    } else {
      from = `${today.slice(0, 7)}-01`;
      to = today;
    }
  }
  const days = daysBetween(from, to) + 1;
  if (days > maxDays) return { ok: false, reason: "too-long", from, to, days };
  return { ok: true, from, to, days };
}

/** Every day from `from` to `to`, inclusive. */
export function allDays(from: string, to: string): string[] {
  const out: string[] = [];
  for (let d = from; d <= to; d = shiftDay(d, 1)) out.push(d);
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// Formatting (same as the script)
// ---------------------------------------------------------------------------------------------------------------

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export const cents = (s: string) => Math.round(Number(s) * 100);

/** 123456789 → "1,234,567.89"; a negative reads "-1,234.00". */
export const money = (c: number) => {
  const neg = c < 0;
  const a = Math.abs(c);
  const whole = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return (neg ? "-" : "") + whole + "." + String(a % 100).padStart(2, "0");
};

/** "Sunday 1 November 2026" (no comma, as in the sample report). */
export const dayLong = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  const wd = new Date(Date.UTC(y, m - 1, dd)).getUTCDay();
  return `${DAYS[wd]} ${dd} ${MONTHS_LONG[m - 1]} ${y}`;
};

/** "01 Nov". */
export const dayShort = (d: string) => {
  const [, m, dd] = d.split("-").map(Number);
  return `${String(dd).padStart(2, "0")} ${MONTHS[m - 1]}`;
};

/** "1 Nov 2026 to 30 Nov 2026" for a footer or a file name. */
export const rangeText = (from: string, to: string) => `${from} to ${to}`;

// ---------------------------------------------------------------------------------------------------------------
// Shaping
// ---------------------------------------------------------------------------------------------------------------

const courseName = (r: RawPaymentRow) =>
  (r.cname && r.cname.trim()) || (r.glabel ? `${r.glabel} ${r.slabel} ${r.ctlabel} (${r.tname})` : "—");

export function toRec(r: RawPaymentRow): PaymentRec {
  const forWhat = r.kind === "ADMISSION" ? "Admission" : r.kind === "SMART_CARD" ? "Smart card" : courseName(r);
  const month = r.kind === "CLASS" && r.by && r.bm ? `${MONTHS[r.bm - 1]} ${r.by}` : "—";
  return {
    id: r.id,
    kind: r.kind,
    d: r.d,
    t: r.t,
    cents: cents(r.amount),
    receipt: "XN-" + (r.ref_min ?? r.id),
    group: r.tref || "id" + r.id,
    // The UID itself is never shown: only that this student's card is registered by UID.
    card: r.card || (r.has_uid ? "UID card" : "—"),
    student: r.student,
    forWhat,
    month,
    tier: r.kind === "CLASS" ? r.tier || "—" : "—",
    tcode: r.kind === "CLASS" ? r.tcode || "" : "",
    mode: r.cm,
    cancelled: r.cancelled,
    cancelReason: r.cancel_reason,
    takenBy: r.taken_by || "—",
  };
}

const sum = (list: PaymentRec[], f: (r: PaymentRec) => boolean) => list.reduce((s, r) => s + (f(r) ? r.cents : 0), 0);

/** Totals of a list of rows. Cancelled rows are counted ONLY in `canc` / `cancAmt`, never in the money or the counts. */
export function statsOf(list: PaymentRec[]): DayStats {
  const l = list.filter((r) => !r.cancelled);
  return {
    total: sum(l, () => true),
    cls: sum(l, (r) => r.kind === "CLASS"),
    adm: sum(l, (r) => r.kind === "ADMISSION"),
    card: sum(l, (r) => r.kind === "SMART_CARD"),
    rows: l.length,
    receipts: new Set(l.map((r) => r.group)).size,
    canc: list.length - l.length,
    cancAmt: sum(list.filter((r) => r.cancelled), () => true),
  };
}

/** "Full", "Full (half month)", "Half (no charge)": the tier's own name plus the month's mode. */
export const tierKey = (r: Pick<PaymentRec, "tier" | "mode">) =>
  r.tier + (r.mode === "HALF" ? " (half month)" : r.mode === "NO_CHARGE" ? " (no charge)" : "");

export function shapePaymentDetails(rows: RawPaymentRow[], from: string, to: string): PaymentDetails {
  const recs = rows.map(toRec);
  const days = allDays(from, to);
  const byDay = new Map<string, PaymentRec[]>(days.map((d) => [d, []]));
  for (const r of recs) byDay.get(r.d)?.push(r);
  const perDay = days.map((d) => ({ d, list: byDay.get(d)!, st: statsOf(byDay.get(d)!) }));
  const grand = statsOf(recs);
  const maxDay = Math.max(1, ...perDay.map((x) => x.st.total));

  const tierStats = new Map<string, TierRow>();
  for (const r of recs.filter((x) => !x.cancelled && x.kind === "CLASS")) {
    const k = tierKey(r);
    const e = tierStats.get(k) ?? { label: k, n: 0, c: 0 };
    e.n++;
    e.c += r.cents;
    tierStats.set(k, e);
  }
  const tiers = [...tierStats.values()].sort((a, b) => b.c - a.c);

  return { from, to, days: perDay, grand, maxDay, tiers, recs };
}

// ---------------------------------------------------------------------------------------------------------------
// CSV (the script's own columns, so an old file and a new one line up)
// ---------------------------------------------------------------------------------------------------------------

const CSV_HEAD = ["Date", "Time", "Receipt", "Card no", "Student", "Paid for", "For month", "Tier", "Half/No-charge month", "Amount", "Cancelled", "Cancel reason", "Taken by"];
const q = (v: unknown) => '"' + String(v ?? "").replace(/"/g, '""') + '"';

export function paymentDetailsCsv(recs: PaymentRec[]): string {
  return (
    "﻿" +
    [CSV_HEAD.map(q).join(",")]
      .concat(
        recs.map((r) =>
          [
            r.d,
            r.t,
            r.receipt,
            r.card,
            r.student,
            r.forWhat,
            r.month,
            r.tier,
            r.mode === "HALF" ? "half month" : r.mode === "NO_CHARGE" ? "no charge" : "",
            (r.cents / 100).toFixed(2),
            r.cancelled ? "YES" : "",
            r.cancelReason || "",
            r.takenBy,
          ]
            .map(q)
            .join(","),
        ),
      )
      .join("\r\n")
  );
}

/** payments-2026-11-01_to_2026-11-30.csv — the script's file name. */
export const csvFileName = (from: string, to: string) => `payments-${from}_to_${to}.csv`;
