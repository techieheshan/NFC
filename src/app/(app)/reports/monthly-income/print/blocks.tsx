import { formatDeduction, formatMoney } from "@/lib/cents";
import type { MonthlyIncome } from "@/lib/report-monthly-income";

import { bandBlock, kpiBlock, noteBlock, tableBlock, type PrintBlock, type PrintMeta } from "../../_ui/blocks";

/** Column widths add up to the portrait measuring width (729). */
export const TEACHER_COLS = [
  { label: "Teacher", width: 165, cls: "nm" },
  { label: "Students", width: 62, num: true },
  { label: "Collected", width: 104, num: true },
  { label: "Institute", width: 100, num: true },
  { label: "Teacher", width: 100, num: true },
  { label: "Advances", width: 90, num: true },
  { label: "Final salary", width: 108, num: true },
];
export const LINE_COLS = [
  { label: "Line", width: 549 },
  { label: "Amount", width: 180, num: true },
];
export const ADVANCE_COLS = [
  { label: "Date", width: 82 },
  { label: "Teacher", width: 150 },
  { label: "Reason", width: 250 },
  { label: "Authorized by", width: 140 },
  { label: "Amount", width: 107, num: true },
];
export const EXPENSE_COLS = [
  { label: "Date", width: 82 },
  { label: "Reason", width: 290 },
  { label: "Authorized by", width: 130 },
  { label: "Staff advance", width: 120 },
  { label: "Amount", width: 107, num: true },
];

/** The institute lines, exactly as the screen lists them. */
export function instituteLines(report: MonthlyIncome): [string, string][] {
  const i = report.institute;
  const lines: [string, string][] = [
    ["Course collections", formatMoney(i.totalCollected)],
    ["Teacher share (paid out)", formatMoney(i.totalTeacherShare)],
    ["Institute share (kept)", formatMoney(i.totalInstituteShare)],
    ["Admission income", formatMoney(i.admissionIncome)],
    ["Smart-card income", formatMoney(i.smartCardIncome)],
  ];
  if (i.otherIncome) lines.push(["Other income", formatMoney(i.otherIncome)]);
  if (i.extraPayments) lines.push(["Extra payments", formatMoney(i.extraPayments)]);
  lines.push(["Xenon expenses", formatDeduction(i.xenonExpenses)]);
  if (i.adjustments)
    lines.push(
      ["Recovered from teachers and staff (salary adjustments)", formatMoney(i.adjustments.recovered)],
      ["Bonuses paid (salary adjustments)", formatDeduction(i.adjustments.bonuses)],
    );
  lines.push(["Institute profit", formatMoney(i.instituteProfit)]);
  return lines;
}

export function incomeSegments(report: MonthlyIncome, meta: PrintMeta): PrintBlock[][] {
  const i = report.institute;
  const warning = !report.reconciles.shares
    ? "Teacher shares + institute keep do not equal course collections."
    : !report.reconciles.profit
      ? "The profit line does not rebuild from its parts."
      : undefined;
  const rounding = report.roundingDelta !== "0.00" ? ` Rounding ${report.roundingDelta}: each slip rounds its two halves separately.` : "";
  const hasAdvance = report.expenses.some((e) => e.isStaffAdvance);
  return [[
    bandBlock("Month-end roll-up", report.label),
    kpiBlock([
      { label: "Course collections", value: formatMoney(i.totalCollected) },
      { label: "Teacher share", value: formatMoney(i.totalTeacherShare) },
      { label: "Institute share", value: formatMoney(i.totalInstituteShare) },
      { label: "Institute profit", value: formatMoney(i.instituteProfit) },
    ]),
    noteBlock("note", `By the date money was received; cancelled payments are not counted.${rounding}`, meta, warning),
    tableBlock({
      id: "teachers",
      title: "Per teacher",
      columns: TEACHER_COLS,
      rows: report.byTeacher.map((t) => [
        t.teacher, t.students, formatMoney(t.collected), formatMoney(t.instituteShare), formatMoney(t.teacherShare), Number(t.advances) > 0 ? formatDeduction(t.advances) : "—", formatMoney(t.finalSalary),
      ]),
      foot: ["Totals", "", formatMoney(i.totalCollected), formatMoney(i.totalInstituteShare), formatMoney(i.totalTeacherShare), formatMoney(report.advancesTotal), ""],
      empty: "No collections this month.",
    }),
    tableBlock({ id: "institute", title: "Institute", columns: LINE_COLS, rows: instituteLines(report) }),
    tableBlock({
      id: "advances",
      title: `Teacher advances — ${formatMoney(report.advancesTotal)}`,
      columns: ADVANCE_COLS,
      rows: report.advances.map((a) => [a.date, a.teacher, a.reason, a.authorizedBy, formatMoney(a.amount)]),
      empty: "No advances this month.",
    }),
    tableBlock({
      id: "expenses",
      title: `Xenon expenses — ${formatMoney(report.expensesTotal)}`,
      // The staff-advance column exists only when there is one to show (a non-admin never has one).
      columns: hasAdvance ? EXPENSE_COLS : EXPENSE_COLS.filter((c) => c.label !== "Staff advance"),
      rows: report.expenses.map((e) => [e.date, e.reason, e.authorizedBy, ...(hasAdvance ? [e.isStaffAdvance ? (e.staff ?? "yes") : "—"] : []), formatMoney(e.amount)]),
      empty: "No expenses this month.",
    }),
  ]];
}

export const incomeFooter = (label: string) => `Xenon Institute · Month-end roll-up · ${label}`;
