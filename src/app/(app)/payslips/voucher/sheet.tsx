import { CollectionBreakdownList } from "@/components/collection-breakdown-list";
import { formatMoney } from "@/lib/cents";
import { colomboNow, to12Hour } from "@/lib/colombo-time";
import { friendlyDate } from "@/lib/friendly-date";
import { SHOW_ALL, showsBreakdown, showsTiers, type PayslipShow } from "@/lib/payslip-display";
import type { Payslip } from "@/lib/payslips";

/**
 * One teacher's payslip, on one A4 page.
 *
 * The body is a per-line table — course, billing month, cards, rate, gross —
 * which is how the old paper slips read and how teachers check them: cards ×
 * rate is arithmetic they can do in their head. What the old slips could not
 * show is the split, because the institute's cut here is PER COURSE (20 / 25 /
 * 30 …), not one flat rate, so every line also carries its own institute and
 * teacher share.
 *
 * No money is computed here. Every figure comes from `buildPayslips` — the same
 * `paidAt` month basis and the same frozen `instituteSharePercentApplied` the
 * payslips screen uses, so the sheet cannot drift from the screen.
 *
 * `break-after-page` is what makes "all teachers" one PDF of standalone sheets:
 * each sheet is self-contained, so a teacher is handed their own page and
 * nothing of anyone else's.
 */
export function PayslipSheet({
  slip,
  teacher,
  monthLabel,
  range,
  last = false,
  show = SHOW_ALL,
}: {
  slip: Payslip;
  teacher: { name: string; nic: string | null; phone: string | null };
  monthLabel: string;
  /** "1 Aug 2026 → 31 Aug 2026", the cash-basis window the figures cover. */
  range: string;
  last?: boolean;
  /** Which parts the admin has left switched on (Settings). Figures are never changed by it. */
  show?: PayslipShow;
}) {
  const now = colomboNow();
  const empty = slip.lines.length === 0;

  return (
    <section
      className={`payslip-sheet bg-white p-8 text-black ${last ? "" : "break-after-page"}`}
    >
      <header className="flex items-start justify-between gap-4 border-b-2 border-black pb-3">
        <div>
          <p className="text-2xl font-bold tracking-widest">XENON</p>
          <p className="text-sm">Institute</p>
        </div>
        <div className="text-right text-sm">
          <p className="text-lg font-semibold">Payslip — {monthLabel}</p>
          <p>{range}</p>
          <p className="text-xs">
            Generated {friendlyDate(now.date)} {to12Hour(now.time)} (Asia/Colombo)
          </p>
        </div>
      </header>

      <div className="mt-4 flex flex-wrap justify-between gap-4 text-sm">
        <div>
          <p className="text-xl font-semibold">{slip.teacher}</p>
          {show.contact && teacher.nic && <p>NIC {teacher.nic}</p>}
          {show.contact && teacher.phone && <p>{teacher.phone}</p>}
        </div>
        {show.cards && (
          <div className="text-right">
            <p>
              <span className="font-medium">{slip.payingStudents}</span> students ·{" "}
              <span className="font-medium">{slip.lineCards}</span> cards
            </p>
            {showsTiers(show) && slip.tierCounts.length > 0 && (
              <p className="text-xs">
                {slip.tierCounts.map((t) => `${t.students} ${t.label.toLowerCase()}`).join(", ")}
              </p>
            )}
          </div>
        )}
      </div>

      {empty ? (
        <p className="mt-6 rounded border border-dashed p-4 text-sm">
          No collections recorded for {slip.teacher} in {monthLabel}.
        </p>
      ) : (
        <table className="mt-4 w-full border-collapse text-[11px]">
          <thead>
            <tr className="border-y border-black text-left">
              <th className="py-1.5 pr-2 font-semibold">Course</th>
              <th className="px-2 py-1.5 font-semibold">Month</th>
              {show.cards && <th className="px-2 py-1.5 text-right font-semibold">Cards</th>}
              {show.rate && <th className="px-2 py-1.5 text-right font-semibold">Rate</th>}
              {show.gross && <th className="px-2 py-1.5 text-right font-semibold">Gross</th>}
              {show.institutePercent && <th className="px-2 py-1.5 text-right font-semibold">Inst %</th>}
              {show.instituteMoney && <th className="px-2 py-1.5 text-right font-semibold">Institute</th>}
              {show.lineTeacher && <th className="py-1.5 pl-2 text-right font-semibold">Teacher</th>}
            </tr>
          </thead>
          <tbody>
            {slip.lines.map((l, i) => (
              <tr key={`${l.courseId}-${l.billingOrder}-${l.rate}-${i}`} className="border-b border-neutral-300">
                <td className="py-1 pr-2">
                  {l.course}
                  {/* Text only, inside the existing cell: no column is added and the column does not grow.
                      `w-0 min-w-full` makes the label add NOTHING to the column's natural width (it takes the
                      width the other cells give it), so it sits on a second line of the same cell. */}
                  {l.halfMonth && <span className="block w-0 min-w-full">(Half month)</span>}
                </td>
                <td className="px-2 py-1 whitespace-nowrap">{l.billingLabel}</td>
                {show.cards && <td className="px-2 py-1 text-right tabular-nums">{l.cards}</td>}
                {show.rate && <td className="px-2 py-1 text-right tabular-nums">{formatMoney(l.rate)}</td>}
                {show.gross && <td className="px-2 py-1 text-right tabular-nums">{formatMoney(l.gross)}</td>}
                {show.institutePercent && <td className="px-2 py-1 text-right tabular-nums">{l.sharePercent}%</td>}
                {show.instituteMoney && <td className="px-2 py-1 text-right tabular-nums">{formatMoney(l.instituteShare)}</td>}
                {show.lineTeacher && <td className="py-1 pl-2 text-right tabular-nums">{formatMoney(l.teacherShare)}</td>}
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-black font-semibold">
              <td className="py-1.5 pr-2" colSpan={2}>Totals</td>
              {show.cards && <td className="px-2 py-1.5 text-right tabular-nums">{slip.lineCards}</td>}
              {show.rate && <td className="px-2 py-1.5" />}
              {show.gross && <td className="px-2 py-1.5 text-right tabular-nums">{formatMoney(slip.totalCollected)}</td>}
              {show.institutePercent && <td className="px-2 py-1.5" />}
              {show.instituteMoney && <td className="px-2 py-1.5 text-right tabular-nums">{formatMoney(slip.totalInstituteShare)}</td>}
              {show.lineTeacher && <td className="py-1.5 pl-2 text-right tabular-nums">{formatMoney(slip.totalTeacherShare)}</td>}
            </tr>
          </tfoot>
        </table>
      )}

      {!empty && showsBreakdown(show) && slip.breakdown && slip.breakdown.length > 0 && (
        <div className="mt-4 text-[11px]">
          <p className="font-semibold">Who paid what</p>
          <CollectionBreakdownList
            className="payslip-paid mt-1"
            breakdown={slip.breakdown}
            headingClass="font-medium"
            lineClass="text-neutral-700"
          />
        </div>
      )}

      <div className="payslip-bottom mt-5 flex flex-wrap items-start justify-between gap-6">
        <div className="min-w-56 flex-1 text-[11px]">
          {show.advanceDetails && <p className="font-semibold">Advances taken</p>}
          {!show.advanceDetails ? null : slip.advanceLines.length === 0 ? (
            <p className="text-neutral-600">None this month.</p>
          ) : (
            <table className="mt-1 w-full border-collapse">
              <tbody>
                {slip.advanceLines.map((a, i) => (
                  <tr key={i} className="border-b border-neutral-300">
                    <td className="py-1 pr-2 whitespace-nowrap">{friendlyDate(a.date)}</td>
                    <td className="py-1 pr-2">
                      {a.reason}
                      {show.authorizer && <span className="block text-neutral-600">authorized by {a.authorizedBy}</span>}
                    </td>
                    <td className="py-1 text-right tabular-nums">{formatMoney(a.amount)}</td>
                  </tr>
                ))}
                <tr className="font-semibold">
                  <td className="py-1 pr-2" colSpan={2}>Total advances</td>
                  <td className="py-1 text-right tabular-nums">{formatMoney(slip.advances)}</td>
                </tr>
              </tbody>
            </table>
          )}
          {slip.adjustmentLines && (
            <>
              <p className="mt-3 font-semibold">Salary adjustments</p>
              <table className="mt-1 w-full border-collapse">
                <tbody>
                  {slip.adjustmentLines.map((a) => (
                    <tr key={a.adjustmentId} className="border-b border-neutral-300">
                      <td className="py-1 pr-2">
                        {a.title}
                        {show.adjustmentNotes && <span className="block text-neutral-600">agreed {friendlyDate(a.consentOn)}: {a.consentNote}</span>}
                      </td>
                      <td className="py-1 text-right tabular-nums">{a.sign}{formatMoney(a.amount)}</td>
                    </tr>
                  ))}
                  <tr className="font-semibold">
                    <td className="py-1 pr-2">Net adjustments</td>
                    <td className="py-1 text-right tabular-nums">{signed(slip.adjustmentsNet ?? "0")}</td>
                  </tr>
                </tbody>
              </table>
            </>
          )}
        </div>

        <div className="w-72 shrink-0 space-y-1 text-sm">
          {show.cards && <Row label="Cards" value={String(slip.lineCards)} />}
          {show.gross && <Row label="Gross collected" value={formatMoney(slip.totalCollected)} />}
          {show.instituteMoney && <Row label="Institute share" value={formatMoney(slip.totalInstituteShare)} />}
          <Row label="Teacher share" value={formatMoney(slip.totalTeacherShare)} />
          <Row label="Advances taken" value={`-${formatMoney(slip.advances)}`} />
          {slip.adjustmentLines?.map((a) => (
            <Row key={a.adjustmentId} label={`Adjustment: ${a.title}`} value={`${a.sign}${formatMoney(a.amount)}`} />
          ))}
          <div className="flex justify-between border-t-2 border-black pt-1.5 text-lg font-bold">
            <span>Final salary</span>
            <span className="tabular-nums">{signed(slip.finalSalary)}</span>
          </div>
          {slip.finalSalary.startsWith("-") && <p className="border border-black px-2 py-1 text-sm font-bold">Owes Xenon {formatMoney(slip.finalSalary.slice(1))}</p>}
        </div>
      </div>

      {show.signatures && (
        <footer className="payslip-sign mt-10 flex justify-between gap-8 text-xs">
          <span className="w-52 border-t border-black pt-1 text-center">Teacher signature</span>
          <span className="w-52 border-t border-black pt-1 text-center">Issued by</span>
        </footer>
      )}
    </section>
  );
}

/** A figure that may be negative, with the plain hyphen the rest of the sheet uses. */
const signed = (value: string) => formatMoney(value).replace("−", "-");

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between">
      <span>{label}</span>
      <span className="tabular-nums">{value}</span>
    </div>
  );
}
