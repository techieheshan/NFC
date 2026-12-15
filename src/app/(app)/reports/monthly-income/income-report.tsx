import { AlertTriangle, Check } from "lucide-react";

import { accentColor } from "@/lib/day-colors";
import type { MonthlyIncome } from "@/lib/report-monthly-income";

/**
 * The month closed off on one screen: who earned what, what the institute kept,
 * and every rupee that left — each with the person who authorised it.
 *
 * Nothing is computed here beyond laying out what the server sent. The shares
 * are the payslip's shares and the profit line is the Payslips admin summary's
 * own figure, so this screen cannot disagree with either.
 */
export function IncomeScreen({ report, pdf }: { report: MonthlyIncome; pdf: React.ReactNode }) {
  const i = report.institute;
  const broken = !report.reconciles.shares || !report.reconciles.profit;

  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-[#6b2fb3] px-4 py-3 text-white">
        <p className="text-sm font-semibold">Institute profit for {report.label}</p>
        <p data-f="profit" className="text-4xl font-bold tabular-nums break-words">{i.instituteProfit}</p>
      </div>

      <div className="flex items-center justify-between gap-3">
        <p className="text-muted-foreground text-xs">By the date money was received (Colombo time), the same as the payslips.</p>
        {pdf}
      </div>

      <details className="rounded-xl border bg-white px-3">
        <summary className="flex min-h-11 cursor-pointer items-center text-sm font-semibold">How the profit is worked out</summary>
        <p className="text-muted-foreground pb-3 text-xs">
          Institute share + admission + smart card − Xenon expenses (+ other
          income and extra payments, and salary adjustments, when the month
          has them). Teacher advances are not in it: they reduce a teacher&rsquo;s own salary, not
          institute profit.
        </p>
      </details>

      {broken && (
        <p role="alert" className="border-destructive bg-destructive-soft text-destructive flex items-center gap-2 rounded-lg border px-4 py-3 text-sm">
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          {!report.reconciles.shares
            ? "Teacher shares + institute keep do not equal course collections."
            : "The profit line does not rebuild from its parts."}
        </p>
      )}

      <h2 className="pt-1 text-base font-bold">Per teacher, as on their payslip</h2>
      {report.byTeacher.length === 0 ? (
        <p className="text-muted-foreground text-sm">No collections this month.</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {report.byTeacher.map((t) => {
            const col = accentColor(t.teacherId);
            return (
              <li key={t.teacherId} data-teacher-card className="min-w-0 rounded-2xl border-2 p-3" style={{ backgroundColor: col.tint, borderColor: col.edge, color: col.ink }}>
                <p data-f="teacher" className="text-sm font-bold break-words">{t.teacher}</p>
                <Row label="Students" name="students" value={t.students} />
                <Row label="Collected" name="collected" value={t.collected} />
                <Row label="Institute share" name="instituteShare" value={t.instituteShare} />
                <Row label="Teacher share" name="teacherShare" value={t.teacherShare} />
                <Row label="Advances" name="advances" value={Number(t.advances) > 0 ? `-${t.advances}` : "—"} />
                <p className="mt-1 flex items-baseline justify-between gap-2 rounded-xl bg-white px-2 py-1.5">
                  <span className="text-xs font-bold">Final salary</span>
                  <span data-f="finalSalary" className="text-lg font-bold tabular-nums">{t.finalSalary}</span>
                </p>
              </li>
            );
          })}
        </ul>
      )}

      <div data-totals className="rounded-2xl border-2 bg-white p-3">
        <p className="text-sm font-bold">All teachers</p>
        <Row label="Collected" name="totalCollected" value={i.totalCollected} />
        <Row label="Institute share" name="totalInstituteShare" value={i.totalInstituteShare} />
        <Row label="Teacher share" name="totalTeacherShare" value={i.totalTeacherShare} />
        <Row label="Advances" name="advancesTotal" value={report.advancesTotal} />
        <p className="text-muted-foreground mt-1 text-xs">
          {report.reconciles.shares ? (
            <>
              Teacher shares + institute keep = course collections
              <Check className="ml-1 inline size-3 align-[-1px]" aria-hidden />
            </>
          ) : (
            "TOTALS DO NOT RECONCILE"
          )}
          {report.roundingDelta !== "0.00" && (
            <>
              {" "}
              (rounding {report.roundingDelta}: each slip rounds its two halves
              separately)
            </>
          )}
        </p>
      </div>

      <Section title="Institute">
        <ul className="divide-y text-sm">
          <Line label="Course collections" value={i.totalCollected} />
          <Line label="Teacher share (paid out)" value={i.totalTeacherShare} muted />
          <Line label="Institute share (kept)" value={i.totalInstituteShare} />
          <Line label="Admission income" value={i.admissionIncome} />
          <Line label="Smart-card income" value={i.smartCardIncome} />
          {i.otherIncome && <Line label="Other income" value={i.otherIncome} />}
          {i.extraPayments && <Line label="Extra payments" value={i.extraPayments} />}
          <Line label="Xenon expenses" value={i.xenonExpenses === "0.00" ? "0.00" : `-${i.xenonExpenses}`} muted />
          {i.adjustments && (
            <>
              <Line label="Recovered from teachers and staff (salary adjustments)" value={i.adjustments.recovered} />
              <Line label="Bonuses paid (salary adjustments)" value={`-${i.adjustments.bonuses}`} muted />
            </>
          )}
          <li data-line className="flex justify-between gap-3 bg-[#f1e8fb] p-3 text-base font-bold text-[#4a1f7d]">
            <span>Institute profit</span>
            <span className="tabular-nums">{i.instituteProfit}</span>
          </li>
        </ul>
      </Section>

      <Section title={`Teacher advances — ${report.advancesTotal}`}>
        <ul className="divide-y text-sm">
          {report.advances.map((a, n) => (
            <li key={n} data-advance className="flex flex-wrap justify-between gap-2 p-3">
              <span className="min-w-0 flex-1">
                <span className="block font-semibold break-words">{a.teacher}</span>
                <span className="text-muted-foreground block text-xs break-words">
                  {a.date} · {a.reason} · authorized by {a.authorizedBy}
                </span>
              </span>
              <span className="font-bold tabular-nums">{a.amount}</span>
            </li>
          ))}
          {report.advances.length === 0 && (
            <li className="text-muted-foreground p-3">No advances this month.</li>
          )}
        </ul>
      </Section>

      <Section title={`Xenon expenses — ${report.expensesTotal}`}>
        <ul className="divide-y text-sm">
          {report.expenses.map((e, n) => (
            <li key={n} data-expense className="flex flex-wrap justify-between gap-2 p-3">
              <span className="min-w-0 flex-1">
                <span className="block break-words">{e.reason}</span>
                <span className="text-muted-foreground block text-xs break-words">
                  {e.date} · authorized by {e.authorizedBy}
                  {e.isStaffAdvance ? ` · staff advance${e.staff ? ` to ${e.staff}` : ""}` : ""}
                </span>
              </span>
              <span className="font-bold tabular-nums">{e.amount}</span>
            </li>
          ))}
          {report.expenses.length === 0 && (
            <li className="text-muted-foreground p-3">No expenses this month.</li>
          )}
        </ul>
      </Section>
    </div>
  );
}

function Row({ label, name, value }: { label: string; name: string; value: string | number }) {
  return (
    <p className="flex items-baseline justify-between gap-2 text-sm">
      <span>{label}</span>
      <span data-f={name} className="font-semibold tabular-nums">{value}</span>
    </p>
  );
}

function Line({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <li data-line className={`flex justify-between gap-3 p-3 ${muted ? "text-muted-foreground" : ""}`}>
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </li>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-2xl border bg-white">
      <h2 className="border-b bg-[#f7f3fd] p-3 font-bold">{title}</h2>
      {children}
    </section>
  );
}
