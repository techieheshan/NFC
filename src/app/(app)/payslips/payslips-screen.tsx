"use client";

import { useState, useTransition } from "react";
import { ChevronDown, ChevronUp, Download, Lock, Receipt } from "lucide-react";

import { downloadReportPdf } from "@/components/reports/report-pdf";
import { CollectionBreakdownList } from "@/components/collection-breakdown-list";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { decimalToCents, formatMoney } from "@/lib/cents";
import { SHOW_ALL, showsBreakdown, type PayslipShow } from "@/lib/payslip-display";
import type { Payslip } from "@/lib/payslips";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";

import type { PayslipView } from "./actions";

export function PayslipsScreen({
  view,
  filterUi,
}: {
  view: PayslipView;
  filterUi: React.ReactNode;
}) {
  const [busy, setBusy] = useState(false);
  const [, startTransition] = useTransition();
  const { report, canSeeInstitute, scopedToOwnSlip, lockedMonthLabel } = view;
  // ADMIN and STAFF screens show everything; a teacher's screen follows the switches. The PDF always does.
  const onScreen = scopedToOwnSlip ? view.show : SHOW_ALL;
  const oneOnly = scopedToOwnSlip || report.slips.length === 1;
  const idle = (s: Payslip) => s.courses.length === 0 && decimalToCents(s.advances) === 0 && !s.adjustmentLines?.length;
  const listed = oneOnly ? report.slips : report.slips.filter((s) => !idle(s));
  const quiet = oneOnly ? [] : report.slips.filter(idle);

  const exportPdf = () => {
    setBusy(true);
    startTransition(async () => {
      try {
        const show = view.show;
        type Column = { on: boolean; head: string; cell: (c: Payslip["courses"][number]) => string | number; total: (s: Payslip) => string };
        const columns: Column[] = [
          { on: true, head: "Course", cell: (c) => c.course, total: () => "TOTAL" },
          { on: show.institutePercent, head: "Share %", cell: (c) => `${c.sharePercent}%`, total: () => "" },
          { on: show.cards, head: "Paying students", cell: (c) => c.payingStudents, total: () => "" },
          { on: show.gross, head: "Collected", cell: (c) => c.collected, total: (s) => s.totalCollected },
          { on: show.instituteMoney, head: "Institute share", cell: (c) => c.instituteShare, total: (s) => s.totalInstituteShare },
        ];
        const used = columns.filter((c) => c.on);
        // The teacher's money is always the last column; its per-class figures are a switch, the total is not.
        const blank = (label: string, value: string) => [label, ...used.slice(1).map(() => ""), value];

        const tables = report.slips.flatMap((s) => [
          {
            title: `${s.teacher} — ${report.label}`,
            head: [...used.map((c) => c.head), "Teacher share"],
            body: [
              ...s.courses.map((c) => [...used.map((col) => col.cell(c)), show.lineTeacher ? c.teacherShare : ""]),
              [...used.map((c) => c.total(s)), s.totalTeacherShare],
              blank("Advances", `-${s.advances}`),
              ...(s.adjustmentLines ?? []).map((a) => blank(`Adjustment: ${a.title}`, `${a.sign}${a.amount}`)),
              blank("FINAL SALARY", s.finalSalary),
            ],
          },
        ]);

        if (canSeeInstitute && report.institute) {
          const i = report.institute;
          tables.push({
            title: "Institute summary",
            head: ["Item", "Amount"],
            body: [
              ["Class fees collected", i.totalCollected],
              ["Institute share of class fees", i.totalInstituteShare],
              ["Teacher shares (paid out)", i.totalTeacherShare],
              ["Admission income (kept in full)", i.admissionIncome],
              ["Smart-card income (kept in full)", i.smartCardIncome],
              ["Teacher advances (not in profit)", i.teacherAdvances],
              ...(i.otherIncome ? [["Other income", i.otherIncome]] : []),
              ...(i.extraPayments ? [["Extra payments", i.extraPayments]] : []),
              ["Xenon expenses", `-${i.xenonExpenses}`],
              ...(i.adjustments ? [["Recovered from teachers and staff (salary adjustments)", i.adjustments.recovered], ["Bonuses paid (salary adjustments)", `-${i.adjustments.bonuses}`]] : []),
              ["INSTITUTE PROFIT", i.instituteProfit],
            ],
          });
        }

        await downloadReportPdf({
          filename: `xenon-payslips-${report.year}-${String(report.month).padStart(2, "0")}.pdf`,
          title: scopedToOwnSlip ? "Xenon — Payslip" : "Xenon — Payslips",
          subtitle: `${report.label} · cash basis (paidAt) · Asia/Colombo`,
          tables,
        });
      } finally {
        setBusy(false);
      }
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {scopedToOwnSlip ? "My payslip" : "Payslips"}
          </h1>
          <p className="text-muted-foreground mt-1 text-sm">
            {report.label} · counted by when the money arrived
            {scopedToOwnSlip && lockedMonthLabel && (
              <span className="ml-1 inline-flex items-center gap-1">
                <Lock className="size-3" aria-hidden />
                last completed month only
              </span>
            )}
          </p>
        </div>
        <Button
          variant="outline"
          onClick={exportPdf}
          disabled={busy || report.slips.length === 0}
          className="gap-2"
        >
          <Download className="size-4" aria-hidden />
          {busy ? "Preparing…" : "Download PDF"}
        </Button>
      </div>

      {filterUi}

      {report.slips.length === 0 ? (
        <div className="rounded-xl border border-dashed p-10 text-center">
          <Receipt className="text-muted-foreground mx-auto size-8" aria-hidden />
          <p className="mt-3 font-medium">Nothing for {report.label}</p>
          <p className="text-muted-foreground mt-1 text-sm">No teachers to show.</p>
        </div>
      ) : (
        <div className="space-y-3">
          {listed.map((s) => (
            <SlipCard key={s.teacherId} slip={s} show={onScreen} label={report.label} open={oneOnly} />
          ))}
          {quiet.length > 0 && (
            <details className="rounded-xl border">
              <summary className="text-muted-foreground min-h-11 cursor-pointer px-4 py-3 text-sm">
                {quiet.length} with nothing in {report.label}
              </summary>
              <p className="border-t px-4 py-3 text-sm break-words">{quiet.map((s) => s.teacher).join(" · ")}</p>
            </details>
          )}
        </div>
      )}

      {canSeeInstitute && report.institute && (
        <div className="space-y-2 rounded-xl border p-4">
          <div className="flex items-center gap-2">
            <p className="font-medium">Institute summary</p>
            <Badge variant="secondary">Admin only</Badge>
          </div>
          {[
            ["Class fees collected", report.institute.totalCollected],
            ["Institute share of class fees", report.institute.totalInstituteShare],
            ["Teacher shares (paid out)", report.institute.totalTeacherShare],
            ["Admission income", report.institute.admissionIncome],
            ["Smart-card income", report.institute.smartCardIncome],
            ["Other income", report.institute.otherIncome],
            ["Extra payments", report.institute.extraPayments],
            ["Xenon expenses", report.institute.xenonExpenses, "-"],
            ["Recovered from teachers and staff (salary adjustments)", report.institute.adjustments?.recovered],
            ["Bonuses paid (salary adjustments)", report.institute.adjustments?.bonuses, "-"],
          ].map(([label, value, sign]) =>
            value && decimalToCents(value) !== 0 ? (
              <Row key={label} label={label!} value={`${sign ?? ""}${money(value)}`} muted={sign === "-"} />
            ) : null,
          )}
          <div className="flex justify-between border-t pt-2 text-base font-semibold">
            <span>Institute profit</span>
            <span className="tabular-nums">{money(report.institute.instituteProfit)}</span>
          </div>
          <details className="text-muted-foreground pt-1 text-xs">
            <summary className="cursor-pointer py-1">How profit is worked out</summary>
            <p className="text-muted-foreground pt-1 text-xs">
              Profit = institute share of class fees + admission + smart-card
              income − Xenon expenses (+ other income, extra payments and salary
              adjustments, when the month has them). Admission and smart-card money is kept whole
              (no teacher split). Teacher advances ({money(report.institute.teacherAdvances)})
              are deliberately excluded — they reduce a teacher&apos;s own salary, not
              institute profit. Staff advances sit inside Xenon expenses, counted once.
            </p>
          </details>
        </div>
      )}
    </div>
  );
}

/** Thousands separators, and a plain hyphen for a negative figure. */
const money = (value: string) => formatMoney(value).replace("−", "-");

/** One teacher: a single line until tapped, so fifteen teachers are a list and not a very long page. */
function SlipCard({ slip: s, show, label, open }: { slip: Payslip; show: PayslipShow; label: string; open: boolean }) {
  const detail = (c: Payslip["courses"][number]) =>
    [
      show.institutePercent && `${c.sharePercent}%`,
      show.cards && `${c.payingStudents} ${c.payingStudents === 1 ? "student" : "students"}`,
      show.gross && `collected ${money(c.collected)}`,
      show.instituteMoney && `institute ${money(c.instituteShare)}`,
    ]
      .filter(Boolean)
      .join(" · ");

  return (
    <details open={open} className="group overflow-hidden rounded-xl border">
      <summary className="flex min-h-14 cursor-pointer list-none items-center gap-3 px-4 py-2 [&::-webkit-details-marker]:hidden">
        <span className="min-w-0 flex-1 font-medium break-words">{s.teacher}</span>
        <span className="text-right">
          <span className="text-muted-foreground block text-xs">Final salary</span>
          <span className="block text-base font-semibold tabular-nums">{money(s.finalSalary)}</span>
        </span>
        <ChevronDown className="text-muted-foreground size-4 shrink-0 group-open:hidden" aria-hidden />
        <ChevronUp className="text-muted-foreground hidden size-4 shrink-0 group-open:block" aria-hidden />
      </summary>

      {s.courses.length === 0 ? (
        <p className="text-muted-foreground border-t px-4 py-4 text-sm">No collections in {label}.</p>
      ) : (
        <>
          {/* Phone: one block per course, so no money is off the side of the screen. */}
          <ul className="divide-y border-t sm:hidden">
            {s.courses.map((c) => (
              <li key={c.courseId} className="px-4 py-2.5 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words">{c.course}</span>
                  {show.lineTeacher && <span className="shrink-0 font-medium tabular-nums">{money(c.teacherShare)}</span>}
                </div>
                {detail(c) && <p className="text-muted-foreground mt-0.5 text-xs tabular-nums">{detail(c)}</p>}
              </li>
            ))}
          </ul>
          <div className="hidden overflow-x-auto border-t sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Course</TableHead>
                  {show.institutePercent && <TableHead className="text-right">Share %</TableHead>}
                  {show.cards && <TableHead className="text-right">Students</TableHead>}
                  {show.gross && <TableHead className="text-right">Collected</TableHead>}
                  {show.instituteMoney && <TableHead className="text-right">Institute</TableHead>}
                  {show.lineTeacher && <TableHead className="text-right">Teacher</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {s.courses.map((c) => (
                  <TableRow key={c.courseId}>
                    <TableCell className="max-w-72 truncate" title={c.course}>
                      {c.course}
                    </TableCell>
                    {show.institutePercent && <TableCell className="text-muted-foreground text-right tabular-nums">{c.sharePercent}%</TableCell>}
                    {show.cards && <TableCell className="text-right tabular-nums">{c.payingStudents}</TableCell>}
                    {show.gross && <TableCell className="text-right tabular-nums">{money(c.collected)}</TableCell>}
                    {show.instituteMoney && <TableCell className="text-muted-foreground text-right tabular-nums">{money(c.instituteShare)}</TableCell>}
                    {show.lineTeacher && <TableCell className="text-right font-medium tabular-nums">{money(c.teacherShare)}</TableCell>}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}

      {showsBreakdown(show) && s.breakdown && s.breakdown.length > 0 && (
        <div className="border-t px-4 py-3 text-sm">
          <p className="text-muted-foreground mb-2 text-xs font-medium tracking-wide uppercase">Who paid what</p>
          <CollectionBreakdownList breakdown={s.breakdown} />
        </div>
      )}

      <div className="space-y-1 border-t px-4 py-3 text-sm">
        {show.gross && <Row label="Collected" value={money(s.totalCollected)} />}
        {/* Screen only (not the voucher, not the PDF): the Half months already inside Collected. */}
        {show.gross && show.cards && s.halfMonths && (
          <p className="text-muted-foreground text-xs">
            incl. Half months: {s.halfMonths.cards} {s.halfMonths.cards === 1 ? "card" : "cards"}, {money(s.halfMonths.gross)}
          </p>
        )}
        {show.instituteMoney && <Row label="Institute share" value={`-${money(s.totalInstituteShare)}`} muted />}
        <Row label="Teacher share" value={money(s.totalTeacherShare)} />
        {decimalToCents(s.advances) !== 0 && <Row label="Advances taken" value={`-${money(s.advances)}`} muted />}
        {s.adjustmentLines?.map((a) => (
          <Row key={a.adjustmentId} label={`Adjustment: ${a.title}`} value={`${a.sign}${money(a.amount)}`} muted />
        ))}
        <div className="flex justify-between border-t pt-1.5 font-semibold">
          <span>Final salary</span>
          <span className="tabular-nums">{money(s.finalSalary)}</span>
        </div>
        {s.finalSalary.startsWith("-") && (
          <p role="status" className="rounded-md border border-red-300 bg-red-50 px-2 py-1 text-sm font-medium text-red-900">
            Owes Xenon {money(s.finalSalary.slice(1))}
          </p>
        )}
      </div>
    </details>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className={`flex justify-between ${muted ? "text-muted-foreground" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
