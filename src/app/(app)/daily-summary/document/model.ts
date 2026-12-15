import { decimalToCents, formatCents, formatDeduction, formatMoney } from "@/lib/cents";
import { computeCashFlow, type BankLine } from "@/lib/cash-flow";
import { classPriceLines, type CourseBreakdown } from "@/lib/collection-breakdown";
import { dayLabelLong, dayLabelShort, documentNumber } from "@/lib/daily-summary-dates";
import type { DayFigures, CancelledSummary, StaffCollected } from "@/lib/daily-summary-extras";
import { friendlyDate } from "@/lib/friendly-date";
import { to12Hour } from "@/lib/colombo-time";
import { otherCashCents, type OtherInSnap } from "@/lib/other-in-snap";
import type { DailySummary } from "@/lib/reports";
import { changeLogRows, formatWhen, type LogRow } from "@/lib/saved-day/log-rows";
import { overBankedBanner } from "@/lib/saved-day/over-bank";
import type { LogEntry } from "@/lib/saved-day/store";

import { includedMonthsNote, ofWhichLines, reconcileWarning, type OfWhichLine } from "../extra-lines";

/**
 * The A4 document, as plain data: everything the sheets print, already formatted. Pure — it reads the
 * data object and the typed values and writes nothing, so what a sheet shows can be tested without a browser.
 * No figure is computed here except the cash flow (integer cents) and column totals; every other number is the
 * data object's own string with thousands separators added.
 */

export type DocCourseRow = { course: string; teacher: string; paid: number; full: number; half: number; quarter: number; free: number; amount: string; lines?: string[] };

export type DocModel = {
  kind: "day" | "range";
  from: string;
  to: string;
  docNo: string;
  /** Long date for a day ("Wednesday, 14 October 2026"); "from → to" for a range. */
  dateText: string;
  generatedText: string;
  generatedBy: string;
  /** Version 1's Done by; null for a draft. */
  preparedBy: string | null;
  /** The admin who checked it; null when not checked (and for a draft). */
  checkedBy: string | null;
  /** "Draft, not saved" | "Saved, version 2, not checked" | "Saved, version 2, checked" (a range: unused). */
  status: string;
  /** "Saved 14 Oct 2026, 4:32 PM by Sadun" (a saved day), else null. */
  savedLine: string | null;
  /** "Last edited 14 Oct 2026, 6:10 PM by Thilini" (version 2 or more), else null. */
  lastEditedLine: string | null;
  /** The end of the footer: "Draft" or "Saved v3". */
  footerStatus: string;
  /** The change log table (version 2 or more), oldest first; null otherwise. */
  changeLog: LogRow[] | null;
  /** "Bank deposits are X more than the drawer should hold. …" on an over-banked saved day, else null. */
  overBankedNote: string | null;
  courses: DocCourseRow[];
  classFees: string;
  ofWhich: OfWhichLine[];
  includedNote: string | null;
  /** "N row(s) do not reconcile. …" or null. */
  reconcileWarning: string | null;
  admission: { count: number; total: string };
  smartCard: { count: number; total: string };
  totalCollected: string;
  teacherAdvances: string;
  xenonExpenses: string;
  net: string;
  flow: null | {
    bringForward: string;
    collected: string;
    /** Cash other income; ABSENT on a day with none. */
    otherIn?: string;
    deductions: string;
    shouldBe: string;
    bankCount: number;
    bankTotal: string;
    left: string;
    overdrawn: boolean;
  };
  /** Other income (cash and bank transfer) with its rows. ABSENT when the day or range has none. */
  otherIn?: { cash: string; bank: string; rows: { date: string; category: string; source: string; receivedBy: string; how: string; amount: string }[] };
  deductions: { date: string; kind: string; person: string; reason: string; authorizedBy: string; amount: string }[];
  bank: { time: string; slip: string; note: string; amount: string }[];
  bankTotal: string;
  staff: { name: string; receipts: number; collected: string }[];
  staffTotal: { receipts: number; collected: string };
  cancelledLine: string | null;
  dayByDay: { date: string; collected: string; deductions: string; net: string; otherCash?: string; otherBank?: string }[];
  dayByDayTotal: { collected: string; deductions: string; net: string; otherCash?: string; otherBank?: string } | null;
};

/** What the document says about a saved version: the status, who saved and last edited it, the change log and any over-bank flag. */
export type SavedDocInfo = {
  version: number;
  /** Version 1: when it was saved and by whom (its Done by). */
  savedAtIso: string;
  savedBy: string;
  /** The newest version when it is version 2 or more: when and by whom. */
  lastEditedAtIso: string | null;
  lastEditedBy: string | null;
  overBankedBy: number | null;
  log: readonly LogEntry[];
};

export function cancelledLine(c: CancelledSummary): string | null {
  return c.receipts === 0 ? null : `Cancelled: ${c.receipts} receipt${c.receipts === 1 ? "" : "s"}, ${formatMoney(c.total)} (not counted)`;
}

export function deductionKind(d: { kind: "TEACHER_ADVANCE" | "XENON"; isStaffAdvance: boolean }): string {
  return d.kind === "TEACHER_ADVANCE" ? "Teacher advance" : d.isStaffAdvance ? "Staff advance" : "Xenon";
}

export function generatedStamp(now: { date: string; time: string }): string {
  return `${friendlyDate(now.date)}, ${to12Hour(now.time)}`;
}

export function buildDocModel(input: {
  report: DailySummary;
  /** Who paid what, for the price lines under each class. */
  breakdown?: readonly CourseBreakdown[];
  cancelled: CancelledSummary;
  generated: { date: string; time: string };
  generatedBy: string;
  /** Single day only. `saved` is set when the day is a SAVED version (the figures above are then the frozen ones). */
  day?: {
    staff: readonly StaffCollected[];
    bringForwardCents: number;
    bank: readonly BankLine[];
    preparedBy: string | null;
    checkedBy: string | null;
    saved?: SavedDocInfo;
  };
  /** Range only. */
  byDay?: { days: readonly DayFigures[]; total: DayFigures };
  /** No-charge months with no attendance; omit when none. */
  noAttendance?: number;
  /** Other income of the day or range; omit on a day with none. Cash is in the cash book; bank transfers are listed apart. */
  otherIn?: OtherInSnap;
  /** Range only, with `otherIn`: cash and bank per day, as the data object's own 2-decimal text. */
  otherByDay?: Record<string, { cash: string; bank: string }>;
}): DocModel {
  const { report } = input;
  const isDay = input.day !== undefined;
  const sv = input.day?.saved;

  const hasPayments = (c: DailySummary["courses"][number]) => c.paidFull + c.paidHalf + c.paidQuarter > 0 || decimalToCents(c.amount) > 0;
  const courses: DocCourseRow[] = report.courses.filter(hasPayments).map((c) => {
    const lines = classPriceLines(input.breakdown ?? [], c.courseId).map((l) => `${l.month} · ${l.text}`);
    return {
      course: c.course, teacher: c.teacher, paid: c.paidFull + c.paidHalf + c.paidQuarter,
      full: c.paidFull, half: c.paidHalf, quarter: c.paidQuarter, free: c.free, amount: formatMoney(c.amount),
      ...(lines.length > 0 ? { lines } : {}),
    };
  });

  const bank = input.day?.bank ?? [];
  const flow = input.day
    ? computeCashFlow({
        bringForward: input.day.bringForwardCents,
        collected: decimalToCents(report.totalCollected),
        deductions: decimalToCents(report.deductions.total),
        otherIn: otherCashCents(input.otherIn),
        bank,
      })
    : null;

  const staff = input.day?.staff ?? [];
  const staffReceipts = staff.reduce((s, r) => s + r.receipts, 0);
  const staffCents = staff.reduce((s, r) => s + decimalToCents(r.collected), 0);

  return {
    kind: isDay ? "day" : "range",
    from: report.from,
    to: report.to,
    docNo: documentNumber(report.from, report.to),
    dateText: isDay ? dayLabelLong(report.from) : `${friendlyDate(report.from)} → ${friendlyDate(report.to)}`,
    generatedText: generatedStamp(input.generated),
    generatedBy: input.generatedBy,
    preparedBy: input.day?.preparedBy ?? null,
    checkedBy: input.day?.checkedBy ?? null,
    status: sv ? `Saved, version ${sv.version}, ${input.day?.checkedBy ? "checked" : "not checked"}` : "Draft, not saved",
    savedLine: sv ? `Saved ${formatWhen(sv.savedAtIso)} by ${sv.savedBy}` : null,
    lastEditedLine: sv && sv.lastEditedAtIso !== null && sv.lastEditedBy !== null ? `Last edited ${formatWhen(sv.lastEditedAtIso)} by ${sv.lastEditedBy}` : null,
    footerStatus: sv ? `Saved v${sv.version}` : "Draft",
    changeLog: sv && sv.version >= 2 ? changeLogRows(sv.log) : null,
    overBankedNote: sv && sv.overBankedBy !== null ? overBankedBanner(sv.overBankedBy) : null,
    courses,
    classFees: formatMoney(report.classTotal),
    ofWhich: ofWhichLines(report, input.noAttendance),
    includedNote: includedMonthsNote(report),
    reconcileWarning: reconcileWarning(report),
    admission: { count: report.admission.count, total: formatMoney(report.admission.total) },
    smartCard: { count: report.smartCard.count, total: formatMoney(report.smartCard.total) },
    totalCollected: formatMoney(report.totalCollected),
    teacherAdvances: formatDeduction(report.deductions.teacherAdvances),
    xenonExpenses: formatDeduction(report.deductions.xenonExpenses),
    net: formatMoney(report.net),
    flow: flow && {
      bringForward: formatCents(flow.bringForward),
      collected: formatCents(flow.collected),
      ...(flow.otherIn !== undefined ? { otherIn: formatCents(flow.otherIn) } : {}),
      deductions: formatCents(flow.deductions),
      shouldBe: formatCents(flow.shouldBe),
      bankCount: bank.length,
      bankTotal: formatCents(flow.bankTotal),
      left: formatCents(flow.left),
      overdrawn: flow.overdrawn,
    },
    ...(input.otherIn
      ? {
          otherIn: {
            cash: formatMoney(input.otherIn.cash),
            bank: formatMoney(input.otherIn.bank),
            rows: input.otherIn.rows.map((r) => ({
              date: dayLabelShort(r.date), category: r.category, source: r.source ?? "—", receivedBy: r.receivedBy,
              how: r.method === "CASH" ? "Cash" : "Bank transfer", amount: formatMoney(r.amount),
            })),
          },
        }
      : {}),
    deductions: report.deductionLines.map((d) => ({
      date: d.date, kind: deductionKind(d), person: d.person ?? "—", reason: d.reason, authorizedBy: d.authorizedBy, amount: formatMoney(d.amount),
    })),
    bank: bank.map((l) => ({ time: to12Hour(l.time), slip: l.slip || "—", note: l.note || "—", amount: formatCents(l.cents) })),
    bankTotal: formatCents(bank.reduce((s, l) => s + l.cents, 0)),
    staff: staff.map((r) => ({ name: r.name, receipts: r.receipts, collected: formatMoney(r.collected) })),
    staffTotal: { receipts: staffReceipts, collected: formatCents(staffCents) },
    cancelledLine: cancelledLine(input.cancelled),
    dayByDay: (input.byDay?.days ?? []).map((d) => ({
      date: dayLabelShort(d.date), collected: formatMoney(d.collected), deductions: formatDeduction(d.deductions), net: formatMoney(d.net),
      ...(input.otherByDay ? { otherCash: formatMoney(input.otherByDay[d.date]?.cash ?? "0.00"), otherBank: formatMoney(input.otherByDay[d.date]?.bank ?? "0.00") } : {}),
    })),
    dayByDayTotal: input.byDay
      ? {
          collected: formatMoney(input.byDay.total.collected), deductions: formatDeduction(input.byDay.total.deductions), net: formatMoney(input.byDay.total.net),
          ...(input.otherIn && input.otherByDay ? { otherCash: formatMoney(input.otherIn.cash), otherBank: formatMoney(input.otherIn.bank) } : {}),
        }
      : null,
  };
}
