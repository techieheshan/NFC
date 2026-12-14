import type { ReactNode } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import type { BankLine } from "@/lib/cash-flow";
import { decimalToCents, formatCents, formatMoney } from "@/lib/cents";
import { breakdownLineText, type CourseBreakdown } from "@/lib/collection-breakdown";
import { to12Hour } from "@/lib/colombo-time";
import type { CancelledSummary, StaffCollected } from "@/lib/daily-summary-extras";
import type { OtherInSnap } from "@/lib/other-in-snap";
import type { DailySummary } from "@/lib/reports";

import { cancelledLine, deductionKind } from "./document/model";
import { ADMISSION_NOTE, ofWhichLines, smartCardLabel } from "./extra-lines";

/**
 * The pieces the draft screen and the saved screen share: the money flow (R1's timeline, unchanged in look and wording), the detail
 * expanders, the chips. Presentational only: no state, no actions. The money in `report` is the data object's own text (live for a
 * draft, frozen for a saved day); the cash flow is integer cents.
 */

export type FlowNumbers = { shouldBe: number; bankTotal: number; left: number; overdrawn: boolean };
export type BankLineView = BankLine & { recordedBy?: string };

export function Chip({ tone, children, label }: { tone: "green" | "amber" | "grey" | "red"; children: ReactNode; label?: string }) {
  const cls =
    tone === "green" ? "bg-green-100 text-green-800" : tone === "amber" ? "bg-amber-100 text-amber-900" : tone === "red" ? "bg-red-100 text-red-800" : "bg-muted text-foreground";
  return <span aria-label={label} className={`inline-block max-w-full break-words rounded-2xl px-3 py-1 text-sm font-medium ${cls}`}>{children}</span>;
}

export function Banner({ tone, children, role }: { tone: "amber" | "red"; children: ReactNode; role?: "alert" | "status" }) {
  const cls = tone === "red" ? "border-red-300 bg-red-50 text-red-900" : "border-amber-300 bg-amber-50 text-amber-900";
  return <div role={role} className={`rounded-md border p-3 text-sm ${cls}`}>{children}</div>;
}

/** One line of the money card. A line with nothing in it is `hidden` until the person asks for the zero lines. */
export function Step({ hidden, children }: { hidden?: boolean; children: ReactNode }) {
  return <li className={`border-b px-3 py-0.5 ${hidden ? "hidden" : ""}`}>{children}</li>;
}

export function Expander({ label, value, sub, children, row, hidden }: { label: string; value?: string; sub?: string; children: ReactNode; row?: boolean; hidden?: boolean }) {
  return (
    <details className={`group ${row ? "px-4" : ""} ${hidden ? "hidden" : ""}`}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 py-1 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">
          <span className="block text-sm font-medium">{label}</span>
          {sub && <span className="text-muted-foreground block text-xs">{sub}</span>}
        </span>
        <span className="flex shrink-0 items-center gap-2">
          {value !== undefined && <span className="text-lg font-semibold tabular-nums">{value}</span>}
          <ChevronDown className="text-muted-foreground size-4 group-open:hidden" aria-hidden />
          <ChevronUp className="text-muted-foreground hidden size-4 group-open:block" aria-hidden />
        </span>
      </summary>
      <div className="space-y-1 pb-3">{children}</div>
    </details>
  );
}

export function Detail({ label, value, sub, strong }: { label: string; value: string; sub?: boolean; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 text-sm ${sub ? "text-muted-foreground pl-4" : ""} ${strong ? "border-t pt-1 font-semibold" : ""}`}>
      <span className="min-w-0 break-words">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

/** The rows of other income under their expander: category, who gave it, who received it, amount. */
export function OtherRows({ rows }: { rows: OtherInSnap["rows"] }) {
  return (
    <ul className="space-y-2">
      {rows.map((r) => (
        <li key={`${r.kind}-${r.id}`} className="text-sm">
          <span className="flex justify-between gap-3">
            <span className="min-w-0 break-words">{r.category}{r.source ? ` — ${r.source}` : ""}</span>
            <span className="shrink-0 tabular-nums">{formatMoney(r.amount)}</span>
          </span>
          <span className="text-muted-foreground block text-xs">Received by {r.receivedBy}</span>
        </li>
      ))}
    </ul>
  );
}

/** The R1 money timeline: Bring-forward + Collected − Deductions = Should be in the drawer; − Taken to bank = Left in drawer. */
export function MoneyFlow({
  report, cancelled, flow, bank, bringForward, onRemoveBank, otherIn, noAttendance, showZero, onToggleZero, zeroBringForward,
}: {
  /** Whether the lines with nothing in them are on screen. The paper and the PDF always have them. */
  showZero: boolean;
  onToggleZero: () => void;
  /** A saved day with no bring-forward: its line goes with the other empty ones. A draft keeps it, to be typed into. */
  zeroBringForward?: boolean;
  report: DailySummary;
  noAttendance?: number;
  /** Other income of the day. Omit (undefined) on a day with none: nothing is drawn then, and the flow is exactly the old one. */
  otherIn?: OtherInSnap;
  cancelled: CancelledSummary;
  flow: FlowNumbers;
  bank: readonly BankLineView[];
  /** The Bring-forward step: a button that opens the field (draft, edit) or a plain row (saved). */
  bringForward: ReactNode;
  onRemoveBank?: (index: number) => void;
}) {
  const lines = ofWhichLines(report, noAttendance);
  const otherCash = otherIn && otherIn.rows.some((r) => r.method === "CASH") ? otherIn.rows.filter((r) => r.method === "CASH") : null;
  const otherBank = otherIn && otherIn.rows.some((r) => r.method === "BANK") ? otherIn.rows.filter((r) => r.method === "BANK") : null;
  const cancelledText = cancelledLine(cancelled);
  const lastBankTime = bank.length > 0 ? bank.map((b) => b.time).sort().at(-1)! : null;
  const noCollected = decimalToCents(report.totalCollected) === 0;
  const noDeductions = decimalToCents(report.deductions.total) === 0;
  const noBank = bank.length === 0;
  const zeroLines = [zeroBringForward, noCollected, noDeductions, noBank].filter(Boolean).length;
  return (
    <>
    <section aria-label="Money flow" className="overflow-hidden rounded-xl border">
        <ol>
          <Step hidden={zeroBringForward && !showZero}>{bringForward}</Step>

          <Step hidden={noCollected && !showZero}>
            <Expander label="+ Collected" value={formatMoney(report.totalCollected)}>
              <Detail label="Class fees" value={formatMoney(report.classTotal)} />
              {lines.map((l) => <Detail key={l.key} sub label={l.label} value={l.total} />)}
              <Detail label={`Admission (${report.admission.count})`} value={formatMoney(report.admission.total)} />
              <p className="text-muted-foreground pl-4 text-xs">{ADMISSION_NOTE}</p>
              <Detail label={smartCardLabel(report.smartCard.count)} value={formatMoney(report.smartCard.total)} />
              <Detail strong label="Total collected" value={formatMoney(report.totalCollected)} />
              {cancelledText && <p className="text-muted-foreground pt-1 text-xs">{cancelledText}</p>}
            </Expander>
          </Step>

          {otherCash && (
            <Step>
              <Expander label="+ Other cash in" sub="Other incomes, taken in cash" value={formatMoney(otherIn!.cash)}>
                <OtherRows rows={otherCash} />
                <Detail strong label="Other cash in" value={formatMoney(otherIn!.cash)} />
              </Expander>
            </Step>
          )}

          <Step hidden={noDeductions && !showZero}>
            <Expander label="− Deductions" value={formatMoney(report.deductions.total)}>
              {report.deductionLines.length === 0 && <p className="text-muted-foreground py-1 text-sm">No deductions.</p>}
              <ul className="space-y-2">
                {report.deductionLines.map((d, i) => (
                  <li key={i} className="text-sm">
                    <span className="flex justify-between gap-3">
                      <span className="min-w-0 break-words">{d.person ? `${d.person} — ` : ""}{d.reason}</span>
                      <span className="shrink-0 tabular-nums">{formatMoney(d.amount)}</span>
                    </span>
                    <span className="text-muted-foreground block text-xs">{deductionKind(d)} · Authorised by {d.authorizedBy}</span>
                  </li>
                ))}
              </ul>
            </Expander>
          </Step>
        </ol>

      {otherBank && (
        <div className="border-b px-3 py-0.5">
          <Expander label="Other income by bank transfer" sub="Not in the drawer" value={formatMoney(otherIn!.bank)}>
            <OtherRows rows={otherBank} />
            <Detail strong label="Other income by bank transfer" value={formatMoney(otherIn!.bank)} />
          </Expander>
        </div>
      )}

      <div className="bg-secondary flex min-h-12 items-center justify-between gap-3 border-b px-3 py-2">
        <span className="min-w-0 break-words text-sm font-bold">Should be in the drawer</span>
        <span className="shrink-0 text-lg font-bold tabular-nums">{formatCents(flow.shouldBe)}</span>
      </div>

        <ol>
          <Step hidden={noBank && !showZero}>
            <Expander
              label="− Taken to bank"
              sub={bank.length === 0 ? "Nothing banked yet" : `${bank.length} line${bank.length === 1 ? "" : "s"} · last ${to12Hour(lastBankTime!)}`}
              value={formatCents(flow.bankTotal)}
            >
              {bank.length === 0 && <p className="text-muted-foreground py-1 text-sm">No money taken to the bank yet.</p>}
              <ul className="space-y-2">
                {bank.map((l, i) => (
                  <li key={i} className="flex items-start justify-between gap-2 text-sm">
                    <span className="min-w-0">
                      <span className="block tabular-nums">{to12Hour(l.time)}{l.slip ? ` · slip ${l.slip}` : ""}</span>
                      {l.note && <span className="text-muted-foreground block break-words text-xs">{l.note}</span>}
                      {l.recordedBy && <span className="text-muted-foreground block break-words text-xs">Recorded by {l.recordedBy}</span>}
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      <span className="tabular-nums">{formatCents(l.cents)}</span>
                      {onRemoveBank && (
                        <button type="button" aria-label={`Remove the ${to12Hour(l.time)} bank line`} onClick={() => onRemoveBank(i)} className="text-muted-foreground grid size-11 place-items-center rounded">
                          <X className="size-4" aria-hidden />
                        </button>
                      )}
                    </span>
                  </li>
                ))}
              </ul>
            </Expander>
          </Step>
        </ol>

      <div className={`flex items-center justify-between gap-3 px-3 py-2.5 text-white ${flow.left < 0 ? "bg-red-700" : "bg-primary"}`}>
        <span className="min-w-0">
          <span className="block break-words text-sm font-medium">Left in drawer</span>
          <span className="block break-words text-xs opacity-90">Suggested as tomorrow&rsquo;s bring-forward</span>
        </span>
        <span className="shrink-0 text-2xl font-semibold tabular-nums">{formatCents(flow.left)}</span>
      </div>
    </section>
    {zeroLines > 0 && (
      <button type="button" aria-pressed={showZero} onClick={onToggleZero} className="text-muted-foreground mx-auto block min-h-11 px-3 text-sm font-medium underline underline-offset-4">
        {showZero ? "Hide lines with 0" : `Show ${zeroLines} line${zeroLines === 1 ? "" : "s"} with 0`}
      </button>
    )}
    </>
  );
}

/** "By course", "Admission and smart card replacement", "Collected by staff". */
export function DetailSections({ report, staff, breakdown }: { report: DailySummary; staff: readonly StaffCollected[]; breakdown?: readonly CourseBreakdown[] }) {
  const withPayments = report.courses.filter((c) => c.paidFull + c.paidHalf + c.paidQuarter > 0 || decimalToCents(c.amount) > 0);
  // Nothing to open is not offered at all; a row that does not reconcile keeps the course list on screen.
  const noCourses = withPayments.length === 0 && report.courses.every((c) => c.reconciles);
  const noCards = report.admission.count === 0 && report.smartCard.count === 0;
  return (
    <section className={`divide-y rounded-xl border ${noCourses && noCards && staff.length === 0 ? "hidden" : ""}`}>
      <Expander label="By course" row hidden={noCourses}>
        <ul className="space-y-3 pt-1">
          {withPayments.map((c) => (
            <li key={c.courseId}>
              <ClassBlock c={c} breakdown={breakdown} />
            </li>
          ))}
          {withPayments.length === 0 && <li className="text-muted-foreground text-sm">No course took a payment.</li>}
        </ul>
      </Expander>
      <Expander label="Admission and smart card replacement" row hidden={noCards}>
        <Detail label={`Admission (${report.admission.count})`} value={formatMoney(report.admission.total)} />
        <p className="text-muted-foreground pl-4 text-xs">{ADMISSION_NOTE}</p>
        <Detail label={smartCardLabel(report.smartCard.count)} value={formatMoney(report.smartCard.total)} />
      </Expander>
      <Expander label="Collected by staff" row hidden={staff.length === 0}>
        {staff.length === 0 && <p className="text-muted-foreground py-1 text-sm">No receipts.</p>}
        {staff.map((r) => (
          <Detail key={r.userId} label={`${r.name} · ${r.receipts} receipt${r.receipts === 1 ? "" : "s"}`} value={formatMoney(r.collected)} />
        ))}
        {staff.length > 0 && <Detail strong label={`Total · ${staff.reduce((s, r) => s + r.receipts, 0)} receipts`} value={formatMoney(report.totalCollected)} />}
      </Expander>
    </section>
  );
}

const MONTH_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** The four count tiles of a class: grey Registered, green Paid, orange Not paid, blue Free. Solid hex colours (Chrome 102), and each carries its word. */
const COUNT_TILES = [
  { key: "registered", word: "Registered", cls: "border-[#CFC6E6] bg-[#F1EFF6] text-[#1A1530]" },
  { key: "paid", word: "Paid", cls: "border-[#2E9E5B] bg-[#D6F2DF] text-[#0B4A24]" },
  { key: "notPaid", word: "Not paid", cls: "border-[#E8851C] bg-[#FFE9CF] text-[#6B3200]" },
  { key: "free", word: "Free", cls: "border-[#2F6FEB] bg-[#DCEBFF] text-[#12326B]" },
] as const;

/**
 * One class, once (the Daily Summary clean-up): the class name bold with its day total at the right, the teacher once and small, four big
 * count tiles, and under them one line per price with a small month word (`Dec · Full ×6 @ 1,500.00 = 9,000.00`). It draws what the data
 * object and the breakdown already say and computes nothing: Paid is the data object's own paidFull + paidHalf + paidQuarter. A saved
 * day carries no breakdown (its snapshot predates it), so it shows the tiles only. Shared by the day screen, the saved day and the range.
 */
export function ClassBlock({ c, breakdown }: { c: DailySummary["courses"][number]; breakdown?: readonly CourseBreakdown[] }) {
  const mine = (breakdown ?? []).filter((b) => b.courseId === c.courseId);
  const counts = { registered: c.registered, paid: c.paidFull + c.paidHalf + c.paidQuarter, notPaid: c.notPaid, free: c.free };
  const months = mine.flatMap((b) => b.months);
  const manyYears = new Set(months.map((m) => m.year)).size > 1;
  return (
    <div data-class-block>
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block break-words text-base font-bold leading-tight">{c.course}</span>
          <span className="text-muted-foreground block break-words text-xs">{c.teacher}</span>
        </span>
        <span className="shrink-0 text-base font-bold tabular-nums">{formatMoney(c.amount)}</span>
      </div>
      <div className="mt-2 grid grid-cols-4 gap-1.5" role="group" aria-label={`${c.course} counts`}>
        {COUNT_TILES.map((t) => (
          <div key={t.key} data-tile={t.key} className={`rounded-lg border px-1 py-1.5 text-center ${t.cls}`}>
            <p className="text-[26px] leading-none font-bold tabular-nums">{counts[t.key]}</p>
            <p className="mt-0.5 text-[11px] leading-tight font-semibold">{t.word}</p>
          </div>
        ))}
      </div>
      {months.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs">
          {months.flatMap((m) =>
            m.lines.map((l) => (
              <li key={`${m.year}-${m.month}-${l.key}`} className="break-words tabular-nums">
                <span className="text-muted-foreground font-semibold">
                  {m.month ? `${MONTH_SHORT[m.month - 1]}${manyYears && m.year ? ` ${String(m.year).slice(2)}` : ""}` : "No month"}
                </span>
                {" · "}
                {breakdownLineText(l)}
              </li>
            )),
          )}
        </ul>
      )}
    </div>
  );
}
