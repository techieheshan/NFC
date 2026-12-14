import Link from "next/link";
import { ChevronDown, ChevronRight, ChevronUp, Download, Printer } from "lucide-react";

import { ReportHeader } from "@/app/(app)/reports/_ui/parts";
import { DateBox } from "@/components/form-boxes";
import { Button } from "@/components/ui/button";
import { colomboNow } from "@/lib/colombo-time";
import { requireNavAccess } from "@/lib/authz";
import { decimalToCents, formatDeduction, formatMoney } from "@/lib/cents";
import { dayLabelShort } from "@/lib/daily-summary-dates";
import { friendlyDate } from "@/lib/friendly-date";

import { loadRangeBundle } from "../bundle";
import { cancelledLine, deductionKind } from "../document/model";
import { ADMISSION_NOTE, ofWhichLines, reconcileWarning, smartCardLabel } from "../extra-lines";
import { ClassBlock } from "../day-parts";
import { ReconcileNotice } from "../reconcile-notice";

export const metadata = { title: "Daily Summary, several days" };

const first = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * "Several days": a quick look, view only. The cash book, the bank lines and the signatures belong to ONE day
 * (rule 24), so there are none here; the document for a range has neither. Dates are validated (a real day in
 * 2000..2100, else today; a range longer than a year is cut), and the per-day figures come from ONE helper
 * that is proven equal to `dailySummary()` for every day.
 */
export default async function RangePage({ searchParams }: PageProps<"/daily-summary/range">) {
  await requireNavAccess("/daily-summary");

  const q = await searchParams;
  const b = await loadRangeBundle(first(q.from), first(q.to));
  const r = b.report;
  const lines = ofWhichLines(r, b.noAttendance);
  const unreconciled = reconcileWarning(r);
  const cancelled = cancelledLine(b.cancelled);
  const withPayments = r.courses.filter((c) => c.paidFull + c.paidHalf + c.paidQuarter > 0 || decimalToCents(c.amount) > 0);
  const docQuery = `from=${b.from}&to=${b.to}`;
  const empty = (d: { collected: string; deductions: string }) => decimalToCents(d.collected) === 0 && decimalToCents(d.deductions) === 0;
  const busyDays = b.byDay.days.filter((d) => !empty(d));
  const emptyDays = b.byDay.days.filter(empty);
  const noDeductions = decimalToCents(r.deductions.total) === 0;
  const btn = "flex h-12 items-center justify-center gap-2 rounded-xl text-base font-bold";

  return (
    <div className="mx-auto w-full max-w-[720px] space-y-3">
      <ReportHeader
        title="Daily Summary"
        back={{ href: `/daily-summary?date=${b.to}`, label: "Back to one day" }}
        action={
          <Link href={`/daily-summary?date=${b.to}`} className="text-primary flex min-h-11 shrink-0 items-center px-1.5 text-sm font-semibold">
            One day
          </Link>
        }
      />

      <form method="get" className="grid grid-cols-2 gap-2">
        <DateBox name="from" label="From" defaultValue={b.from} today={colomboNow().date} max={colomboNow().date} />
        <DateBox name="to" label="To" defaultValue={b.to} today={colomboNow().date} max={colomboNow().date} />
        <Button type="submit" className="col-span-2 h-12 rounded-xl text-base font-bold">Show these days</Button>
      </form>

      <p className="text-center text-sm">
        <span className="block font-semibold">{dayLabelShort(b.from)} – {dayLabelShort(b.to)}</span>
        <span className="text-muted-foreground block text-xs">Range, view only</span>
      </p>
      {b.clamped && <p role="status" className="text-sm text-amber-800">That range is longer than a year, so it was cut to {dayLabelShort(b.from)} – {dayLabelShort(b.to)}.</p>}


      <section aria-label="Totals" className="grid grid-cols-2 gap-2">
        <Hero label="Total collected" value={formatMoney(r.totalCollected)} color={`border ${noDeductions ? "col-span-2" : ""}`} />
        <Hero label="Deductions" value={formatDeduction(r.deductions.total)} color={`border ${noDeductions ? "hidden" : ""}`} />
        <Hero label="Net" value={formatMoney(r.net)} color="col-span-2 bg-primary text-primary-foreground" strong />
      </section>

      <section aria-label="Day by day" className="rounded-xl border">
        <h2 className="px-4 pt-3 text-sm font-semibold">Day by day</h2>
        <ul className="divide-y">
          {busyDays.map((d) => (
            <li key={d.date}>
              <Link href={`/daily-summary?date=${d.date}`} className="flex min-h-12 items-center gap-2 px-4 py-2">
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-medium">{dayLabelShort(d.date)}</span>
                  <span className="text-muted-foreground block text-xs">
                    Collected {formatMoney(d.collected)}
                    {decimalToCents(d.deductions) !== 0 && ` · Deductions ${formatDeduction(d.deductions)}`}
                  </span>
                </span>
                <span className="shrink-0 text-lg font-semibold tabular-nums">{formatMoney(d.net)}</span>
                <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
              </Link>
            </li>
          ))}
          {emptyDays.length > 0 && (
            <li>
              <details className="group">
                <summary className="text-muted-foreground flex min-h-11 cursor-pointer list-none items-center justify-between px-4 text-sm [&::-webkit-details-marker]:hidden">
                  <span>{emptyDays.length} day{emptyDays.length === 1 ? "" : "s"} with nothing collected</span>
                  <ChevronDown className="size-4 group-open:hidden" aria-hidden />
                  <ChevronUp className="hidden size-4 group-open:block" aria-hidden />
                </summary>
                <ul className="divide-y border-t">
                  {emptyDays.map((d) => (
                    <li key={d.date}>
                      <Link href={`/daily-summary?date=${d.date}`} className="flex min-h-11 items-center justify-between gap-2 px-4 text-sm">
                        <span>{dayLabelShort(d.date)}</span>
                        <ChevronRight className="text-muted-foreground size-4 shrink-0" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              </details>
            </li>
          )}
          <li className="bg-secondary flex items-center justify-between gap-3 px-4 py-3">
            <span className="min-w-0">
              <span className="block text-sm font-semibold">Total</span>
              <span className="text-muted-foreground block text-xs">
                Collected {formatMoney(b.byDay.total.collected)}
                {!noDeductions && ` · Deductions ${formatDeduction(b.byDay.total.deductions)}`}
              </span>
            </span>
            <span className="shrink-0 text-lg font-semibold tabular-nums">{formatMoney(b.byDay.total.net)}</span>
          </li>
        </ul>
      </section>

      {b.otherIn && (
        <section aria-label="Other incomes" className="space-y-1 rounded-xl border p-4">
          <h2 className="pb-1 text-sm font-semibold">Other incomes (not part of Net)</h2>
          <Row label="Other cash in" value={formatMoney(b.otherIn.cash)} />
          <Row label="Other income by bank transfer (not in the drawer)" value={formatMoney(b.otherIn.bank)} />
          <ul className="divide-y pt-1">
            {Object.entries(b.otherByDay ?? {}).filter(([, v]) => v.cash !== "0.00" || v.bank !== "0.00").sort(([x], [y]) => x.localeCompare(y)).map(([day, v]) => (
              <li key={day} className="flex items-center justify-between gap-3 py-2 text-sm">
                <span>{dayLabelShort(day)}</span>
                <span className="text-muted-foreground text-xs">Cash {formatMoney(v.cash)} · Bank {formatMoney(v.bank)}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="space-y-1 rounded-xl border p-4">
        <h2 className="pb-1 text-sm font-semibold">Other income and totals</h2>
        <Row label="Class fees" value={formatMoney(r.classTotal)} />
        {lines.map((l) => <Row key={l.key} sub label={l.label} value={l.total} />)}
        <Row label={`Admission (${r.admission.count})`} value={formatMoney(r.admission.total)} />
        <p className="text-muted-foreground pl-4 text-xs">{ADMISSION_NOTE}</p>
        <Row label={smartCardLabel(r.smartCard.count)} value={formatMoney(r.smartCard.total)} />
        <Row strong label="Total collected" value={formatMoney(r.totalCollected)} />
        {cancelled && <p className="text-muted-foreground pt-1 text-xs">{cancelled}</p>}
      </section>

      <section className={`space-y-1 rounded-xl border p-4 ${noDeductions && r.deductionLines.length === 0 ? "hidden" : ""}`}>
        <h2 className="pb-1 text-sm font-semibold">Deductions</h2>
        <Row label="Teacher advances" value={formatDeduction(r.deductions.teacherAdvances)} />
        <Row label="Xenon expenses" value={formatDeduction(r.deductions.xenonExpenses)} />
        {r.deductionLines.some((d) => d.isStaffAdvance) && <p className="text-muted-foreground pt-1 text-xs">Staff advances are inside Xenon expenses.</p>}
        <details className="group pt-2">
          <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between text-sm font-medium [&::-webkit-details-marker]:hidden">
            <span>Every deduction ({r.deductionLines.length})</span>
            <ChevronDown className="text-muted-foreground size-4 group-open:hidden" aria-hidden />
            <ChevronUp className="text-muted-foreground hidden size-4 group-open:block" aria-hidden />
          </summary>
          <ul className="space-y-2 pb-1">
            {r.deductionLines.map((d, i) => (
              <li key={i} className="text-sm">
                <span className="flex justify-between gap-3"><span className="min-w-0 break-words">{d.person ? `${d.person} — ` : ""}{d.reason}</span><span className="shrink-0 tabular-nums">{formatMoney(d.amount)}</span></span>
                <span className="text-muted-foreground block text-xs">{friendlyDate(d.date)} · {deductionKind(d)} · Authorised by {d.authorizedBy}</span>
              </li>
            ))}
          </ul>
        </details>
      </section>

      <ReconcileNotice text={unreconciled} />

      <section className="rounded-xl border px-4">
        <details className="group">
          <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between text-sm font-semibold [&::-webkit-details-marker]:hidden">
            <span>By course</span>
            <ChevronDown className="text-muted-foreground size-4 group-open:hidden" aria-hidden />
            <ChevronUp className="text-muted-foreground hidden size-4 group-open:block" aria-hidden />
          </summary>
          <ul className="space-y-3 pb-3">
            {withPayments.map((c) => (
              <li key={c.courseId}>
                <ClassBlock c={c} breakdown={b.breakdown} />
              </li>
            ))}
            {withPayments.length === 0 && <li className="text-muted-foreground text-sm">No course took a payment.</li>}
          </ul>
        </details>
      </section>

      <p className="text-muted-foreground text-sm">A range is a quick look. The cash book and signatures belong to a single day.</p>

      <div className="grid grid-cols-2 gap-3 pb-6">
        <Link href={`/daily-summary/document?${docQuery}&auto=print`} className={`${btn} border-input bg-background border`}><Printer className="size-5" aria-hidden />Print</Link>
        <Link href={`/daily-summary/document?${docQuery}&auto=pdf`} className={`${btn} bg-primary text-primary-foreground`}><Download className="size-5" aria-hidden />Download PDF</Link>
      </div>
    </div>
  );
}

function Hero({ label, value, color, strong }: { label: string; value: string; color: string; strong?: boolean }) {
  return (
    <div className={`min-w-0 rounded-2xl px-3 py-2 ${color}`}>
      <p className={`font-bold leading-tight break-words tabular-nums ${strong ? "text-3xl" : "text-xl"}`}>{value}</p>
      <p className="text-xs font-semibold">{label}</p>
    </div>
  );
}

function Row({ label, value, sub, strong }: { label: string; value: string; sub?: boolean; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 text-sm ${sub ? "text-muted-foreground pl-4" : ""} ${strong ? "border-t pt-1 font-semibold" : ""}`}>
      <span className="min-w-0 break-words">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}
