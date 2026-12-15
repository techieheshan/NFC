import type { PayslipReport } from "@/lib/payslips";
import { SHOW_ALL, showsBreakdown, showsTiers, type PayslipPart, type PayslipShow } from "@/lib/payslip-display";

/**
 * A teacher's own report with the switched-off parts BLANKED on the server, so they are not merely hidden in the
 * browser. Same keys, same types: a phone still running older code reads the shape it expects. With everything
 * on, the report itself is returned, untouched.
 */
export function redactPayslipReport(report: PayslipReport, show: PayslipShow): PayslipReport {
  if ((Object.keys(SHOW_ALL) as PayslipPart[]).every((p) => show[p])) return report;
  const keep = <T,>(on: boolean, value: T, blank: T) => (on ? value : blank);

  return {
    ...report,
    slips: report.slips.map((slip) => {
      const { breakdown, halfMonths, adjustmentLines, ...rest } = slip;
      return {
        ...rest,
        payingStudents: keep(show.cards, rest.payingStudents, 0),
        lineCards: keep(show.cards, rest.lineCards, 0),
        tierCounts: keep(showsTiers(show), rest.tierCounts, []),
        courses: rest.courses.map((c) => ({
          ...c,
          sharePercent: keep(show.institutePercent, c.sharePercent, ""),
          instituteShare: keep(show.instituteMoney, c.instituteShare, ""),
          collected: keep(show.gross, c.collected, ""),
          teacherShare: keep(show.lineTeacher, c.teacherShare, ""),
          payingStudents: keep(show.cards, c.payingStudents, 0),
        })),
        lines: rest.lines.map((l) => ({
          ...l,
          cards: keep(show.cards, l.cards, 0),
          rate: keep(show.rate, l.rate, ""),
          gross: keep(show.gross, l.gross, ""),
          sharePercent: keep(show.institutePercent, l.sharePercent, ""),
          instituteShare: keep(show.instituteMoney, l.instituteShare, ""),
          teacherShare: keep(show.lineTeacher, l.teacherShare, ""),
        })),
        totalCollected: keep(show.gross, rest.totalCollected, ""),
        totalInstituteShare: keep(show.instituteMoney, rest.totalInstituteShare, ""),
        advanceLines: keep(show.advanceDetails, rest.advanceLines.map((a) => ({ ...a, authorizedBy: keep(show.authorizer, a.authorizedBy, "") })), []),
        ...(showsBreakdown(show) && breakdown ? { breakdown } : {}),
        ...(show.gross && show.cards && halfMonths ? { halfMonths } : {}),
        ...(adjustmentLines
          ? { adjustmentLines: adjustmentLines.map((a) => ({ ...a, consentNote: keep(show.adjustmentNotes, a.consentNote, ""), consentOn: keep(show.adjustmentNotes, a.consentOn, "") })) }
          : {}),
      };
    }),
  };
}
