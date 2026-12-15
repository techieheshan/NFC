import type { ReactNode } from "react";
import { ChevronDown, ChevronUp, X } from "lucide-react";

import type { BankLine } from "@/lib/cash-flow";
import { decimalToCents, formatCents, formatMoney } from "@/lib/cents";
import type { CourseBreakdown } from "@/lib/collection-breakdown";
import { to12Hour } from "@/lib/colombo-time";
import type { CancelledSummary, StaffCollected } from "@/lib/daily-summary-extras";
import type { OtherInSnap } from "@/lib/other-in-snap";
import type { DailySummary } from "@/lib/reports";

import { cancelledLine, deductionKind } from "./document/model";
import { ADMISSION_NOTE, ofWhichLines, smartCardLabel } from "./extra-lines";
import { classScreenLines, feeRows, repeatNotes, type FeeRow } from "./screen-lines";

/**
 * The pieces the draft screen and the saved screen share: the money flow (R1's order and wording, one coloured card per step), the detail
 * cards, the chips. Presentational only: no state, no actions. The money in `report` is the data object's own text (live for a
 * draft, frozen for a saved day); the cash flow is integer cents. Solid hex colours only (Chrome 102).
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

const TONES = {
  grey: { box: "border-[#CFC6E6]", head: "bg-[#F1EFF6] text-[#1A1530]", badge: "bg-[#4A4560]" },
  green: { box: "border-[#8FD0A8]", head: "bg-[#D9F2E2] text-[#0E6B37]", badge: "bg-[#0E6B37]" },
  teal: { box: "border-[#8ED5D0]", head: "bg-[#D6F3F1] text-[#0B5F5A]", badge: "bg-[#0B5F5A]" },
  orange: { box: "border-[#F2B48C]", head: "bg-[#FFE4D3] text-[#A2400B]", badge: "bg-[#A2400B]" },
  purple: { box: "border-[#B79CF0]", head: "bg-[#E9DDFF] text-[#4B1D95]", badge: "bg-[#4B1D95]" },
  blue: { box: "border-[#9CBCF0]", head: "bg-[#DCEBFF] text-[#1B4FA8]", badge: "bg-[#1B4FA8]" },
} as const;
export type Tone = keyof typeof TONES;

const CARD = "overflow-hidden rounded-2xl border bg-background";

/** A coloured card that opens with a tap. A label that starts with a sign ("+ Collected") draws the sign in a round badge. `footer` stays
 *  on screen whether the card is open or not. */
export function Expander({ label, value, sub, children, hidden, tone = "grey", defaultOpen, footer }: {
  label: string; value?: string; sub?: string; children: ReactNode; hidden?: boolean; tone?: Tone; defaultOpen?: boolean; footer?: ReactNode;
}) {
  const t = TONES[tone];
  const signed = /^([+−]) (.*)$/.exec(label);
  return (
    <div data-step={label} className={`${CARD} ${t.box} ${hidden ? "hidden" : ""}`}>
      <details className="group" open={defaultOpen}>
        <summary className={`flex min-h-14 cursor-pointer list-none items-center justify-between gap-2 px-3 py-2 [&::-webkit-details-marker]:hidden ${t.head}`}>
          <span className="flex min-w-0 items-center gap-2.5">
            {signed && <span className={`grid size-7 shrink-0 place-items-center rounded-full text-lg leading-none font-bold text-white ${t.badge}`}>{signed[1]}</span>}
            <span className="min-w-0">
              <span className="block break-words text-base leading-tight font-bold">{signed ? signed[2] : label}</span>
              {sub && <span className="block text-xs">{sub}</span>}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {value !== undefined && <span className="text-xl font-bold tabular-nums">{value}</span>}
            <ChevronDown className="size-4 group-open:hidden" aria-hidden />
            <ChevronUp className="hidden size-4 group-open:block" aria-hidden />
          </span>
        </summary>
        <div className="space-y-1 px-3 py-2">{children}</div>
      </details>
      {footer}
    </div>
  );
}

const FEE_CHIP: Record<FeeRow["tone"] | "other" | "cancelled", string> = {
  full: "bg-[#D9F2E2] text-[#0E6B37]",
  combo: "bg-[#E9DDFF] text-[#4B1D95]",
  tier: "bg-[#FFE9CF] text-[#7A3B00]",
  half: "bg-[#FFE9CF] text-[#7A3B00]",
  none: "bg-[#E8E6EE] text-[#4A4560]",
  other: "bg-[#DCEBFF] text-[#1B4FA8]",
  cancelled: "bg-[#FDE2E2] text-[#A11D1D]",
};

/** One row of Collected: how many, what, how much. */
function CountRow({ tone, count, label, note, value, struck }: { tone: keyof typeof FEE_CHIP; count: number; label: string; note?: string; value: string; struck?: boolean }) {
  return (
    <div className="flex min-h-8 items-center justify-between gap-2 border-t py-1 text-sm">
      <span className="flex min-w-0 items-center gap-2">
        <span className={`min-w-8 shrink-0 rounded-lg px-1.5 py-0.5 text-center text-xs font-bold tabular-nums ${FEE_CHIP[tone]}`}>{count}</span>
        <span className="min-w-0 break-words">
          {label}
          {note && <span className="text-muted-foreground block text-xs">{note}</span>}
        </span>
      </span>
      <span className={`shrink-0 font-semibold tabular-nums ${struck ? "text-[#A11D1D] line-through" : ""}`}>{value}</span>
    </div>
  );
}

function GroupHead({ label, value }: { label: string; value: string }) {
  return (
    <p className="flex justify-between gap-3 pt-1 text-base font-bold">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </p>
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

/** The R1 money flow: Bring-forward + Collected − Deductions = Should be in the drawer; − Taken to bank = Left in drawer. */
export function MoneyFlow({
  report, cancelled, flow, bank, bringForward, editable, onRemoveBank, bankAction, otherIn, noAttendance, breakdown, openAll, showZero, onToggleZero,
}: {
  /** Whether the cards with nothing in them are on screen. The paper and the PDF always have them. */
  showZero: boolean;
  onToggleZero: () => void;
  report: DailySummary;
  noAttendance?: number;
  /** The price lines, to split Class fees by what was charged. Without them (or if they do not add up) Class fees is one line. */
  breakdown?: readonly CourseBreakdown[];
  /** A day not saved yet: the cards start open. */
  openAll?: boolean;
  /** Other income of the day. Omit (undefined) on a day with none: nothing is drawn then, and the flow is exactly the old one. */
  otherIn?: OtherInSnap;
  cancelled: CancelledSummary;
  flow: FlowNumbers;
  bank: readonly BankLineView[];
  /** The Bring-forward step: a button that opens the field (draft, edit) or a plain row (saved). */
  bringForward: ReactNode;
  editable?: boolean;
  onRemoveBank?: (index: number) => void;
  /** The "Take money to bank" button; it stays on screen even when the card is closed. */
  bankAction: ReactNode;
}) {
  const fees = feeRows(report, breakdown, noAttendance);
  const lines = ofWhichLines(report, noAttendance);
  const otherCash = otherIn && otherIn.rows.some((r) => r.method === "CASH") ? otherIn.rows.filter((r) => r.method === "CASH") : null;
  const otherBank = otherIn && otherIn.rows.some((r) => r.method === "BANK") ? otherIn.rows.filter((r) => r.method === "BANK") : null;
  const cancelledText = cancelledLine(cancelled);
  const otherFees = decimalToCents(report.admission.total) + decimalToCents(report.smartCard.total);
  const lastBankTime = bank.length > 0 ? bank.map((b) => b.time).sort().at(-1)! : null;
  const noCollected = decimalToCents(report.totalCollected) === 0 && !cancelledText && !report.noChargeMonths;
  const noDeductions = decimalToCents(report.deductions.total) === 0;
  const zeroLines = [noCollected, noDeductions].filter(Boolean).length;
  return (
    <>
    <section aria-label="Money flow" className="space-y-2.5">
      <div className={`rounded-2xl border bg-[#F1EFF6] px-3 py-1.5 ${editable ? "border-[#7C2FD6]" : "border-[#CFC6E6]"}`}>{bringForward}</div>

      <Expander tone="green" label="+ Collected" value={formatMoney(report.totalCollected)} hidden={noCollected && !showZero} defaultOpen={openAll}>
        {fees ? (
          <>
            <GroupHead label="Class fees" value={formatMoney(report.classTotal)} />
            {fees.map((f) => <CountRow key={f.key} tone={f.tone} count={f.count} label={f.label} value={f.total} />)}
          </>
        ) : (
          <>
            <Detail label="Class fees" value={formatMoney(report.classTotal)} />
            {lines.map((l) => <Detail key={l.key} sub label={l.label} value={l.total} />)}
          </>
        )}
        {(report.admission.count > 0 || report.smartCard.count > 0) && <GroupHead label="Other" value={formatCents(otherFees)} />}
        {report.admission.count > 0 && <CountRow tone="other" count={report.admission.count} label="Admission" note={ADMISSION_NOTE} value={formatMoney(report.admission.total)} />}
        {report.smartCard.count > 0 && (
          <CountRow tone="other" count={report.smartCard.count} label={smartCardLabel(report.smartCard.count).replace(/ \(\d+\)$/, "")} value={formatMoney(report.smartCard.total)} />
        )}
        {cancelledText && <CountRow tone="cancelled" count={cancelled.receipts} label="Cancelled · not counted" value={formatMoney(cancelled.total)} struck />}
      </Expander>

      {otherCash && (
        <Expander tone="teal" label="+ Other cash in" sub="Other incomes, taken in cash" value={formatMoney(otherIn!.cash)} defaultOpen={openAll}>
          <OtherRows rows={otherCash} />
        </Expander>
      )}

      <Expander tone="orange" label="− Deductions" value={formatMoney(report.deductions.total)} hidden={noDeductions && !showZero} defaultOpen={openAll}>
        {report.deductionLines.length === 0 && <p className="text-muted-foreground py-1 text-sm">No deductions.</p>}
        <ul className="space-y-2">
          {report.deductionLines.map((d, i) => (
            <li key={i} className="text-sm">
              <span className="flex justify-between gap-3">
                <span className="min-w-0 break-words">{d.person ? `${d.person} — ` : ""}{d.reason}</span>
                <span className="shrink-0 font-semibold tabular-nums">{formatMoney(d.amount)}</span>
              </span>
              <span className="text-muted-foreground block text-xs">{deductionKind(d)} · Authorised by {d.authorizedBy}</span>
            </li>
          ))}
        </ul>
      </Expander>

      {otherBank && (
        <Expander tone="grey" label="Other income by bank transfer" sub="Not in the drawer" value={formatMoney(otherIn!.bank)}>
          <OtherRows rows={otherBank} />
        </Expander>
      )}

      <div className="flex min-h-14 items-center justify-between gap-3 rounded-2xl border border-[#B79CF0] bg-[#E9DDFF] px-3 py-2 text-[#4B1D95]">
        <span className="min-w-0 break-words text-base font-bold">Should be in the drawer</span>
        <span className="shrink-0 text-xl font-bold tabular-nums">{formatCents(flow.shouldBe)}</span>
      </div>

      <Expander
        tone="blue"
        label="− Taken to bank"
        sub={bank.length === 0 ? "Nothing banked yet" : `${bank.length} line${bank.length === 1 ? "" : "s"} · last ${to12Hour(lastBankTime!)}`}
        value={formatCents(flow.bankTotal)}
        defaultOpen
        footer={<div className="px-3 pb-3">{bankAction}</div>}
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
                <span className="font-semibold tabular-nums">{formatCents(l.cents)}</span>
                {onRemoveBank && (
                  <button type="button" aria-label={`Remove the ${to12Hour(l.time)} bank line`} onClick={() => onRemoveBank(i)} className="text-muted-foreground grid size-11 place-items-center rounded-lg border">
                    <X className="size-4" aria-hidden />
                  </button>
                )}
              </span>
            </li>
          ))}
        </ul>
      </Expander>

      <div className={`flex items-center justify-between gap-3 rounded-2xl px-3 py-3 text-white ${flow.left < 0 ? "bg-red-700" : "bg-primary"}`}>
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

/** "By course" and "Collected by staff". Admission and smart card are rows of Collected, so they are not listed a second time. */
export function DetailSections({ report, staff, breakdown, openAll }: { report: DailySummary; staff: readonly StaffCollected[]; breakdown?: readonly CourseBreakdown[]; openAll?: boolean }) {
  const withPayments = report.courses.filter((c) => c.paidFull + c.paidHalf + c.paidQuarter > 0 || decimalToCents(c.amount) > 0);
  // Nothing to open is not offered at all; a row that does not reconcile keeps the course list on screen.
  const noCourses = withPayments.length === 0 && report.courses.every((c) => c.reconciles);
  return (
    <div className="space-y-2.5">
      <Expander tone="purple" label="By course" value={formatMoney(report.classTotal)} hidden={noCourses} defaultOpen={openAll}>
        <ul className="divide-y">
          {withPayments.map((c) => (
            <li key={c.courseId} className="py-2.5">
              <ClassBlock c={c} breakdown={breakdown} />
            </li>
          ))}
          {withPayments.length === 0 && <li className="text-muted-foreground text-sm">No course took a payment.</li>}
        </ul>
      </Expander>
      <Expander tone="green" label="Collected by staff" value={formatMoney(report.totalCollected)} hidden={staff.length === 0} defaultOpen={openAll}>
        <ul className="divide-y">
          {staff.map((r) => (
            <li key={r.userId} className="flex justify-between gap-3 py-1.5 text-sm">
              <span className="min-w-0 break-words">
                {r.name}
                <span className="text-muted-foreground block text-xs">{r.receipts} receipt{r.receipts === 1 ? "" : "s"}</span>
              </span>
              <span className="shrink-0 font-semibold tabular-nums">{formatMoney(r.collected)}</span>
            </li>
          ))}
        </ul>
      </Expander>
    </div>
  );
}

/**
 * One class, once: the name bold with its day total at the right, the teacher once and small, how many students paid, and under it one
 * line per price (`Dec  Full × 6 @ 1,500.00 … 9,000.00`). It draws what the data object and the breakdown already say and computes no
 * money: "students paid" is the data object's own paidFull + paidHalf + paidQuarter. Shared by the day screen, the saved day and the range.
 */
export function ClassBlock({ c, breakdown }: { c: DailySummary["courses"][number]; breakdown?: readonly CourseBreakdown[] }) {
  const lines = classScreenLines(breakdown ?? [], c.courseId);
  const notes = repeatNotes(breakdown ?? [], c.courseId);
  const paid = c.paidFull + c.paidHalf + c.paidQuarter;
  return (
    <div data-class-block>
      <div className="flex items-start justify-between gap-3">
        <span className="min-w-0">
          <span className="block break-words text-base font-bold leading-tight">{c.course}</span>
          <span className="text-muted-foreground block break-words text-xs">{c.teacher}</span>
        </span>
        <span className="shrink-0 text-lg font-bold tabular-nums">{formatMoney(c.amount)}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
        <span data-paid className="rounded-full bg-[#D6F2DF] px-3 py-1 text-sm font-bold text-[#0B4A24]">{paid} {paid === 1 ? "student" : "students"} paid</span>
        {notes.map((n) => <span key={n} className="rounded-full bg-[#FFE9CF] px-2.5 py-1 text-xs font-bold text-[#6B3200]">{n}</span>)}
      </div>
      {lines.length > 0 && (
        <ul className="mt-1.5 space-y-1 text-[13px]">
          {lines.map((l) => (
            <li key={l.key} className="flex justify-between gap-2 tabular-nums">
              <span className="min-w-0 break-words">
                <span className="text-muted-foreground font-semibold">{l.month}</span> {l.what}
              </span>
              <span className="shrink-0 font-semibold">{l.total}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
