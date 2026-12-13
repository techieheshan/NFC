import type { NotPaidReport } from "@/lib/report-not-paid";

import { bandBlock, emptyBlock, kpiBlock, noteBlock, tableBlock, type PrintBlock, type PrintMeta } from "../../_ui/blocks";

/** Column widths add up to the portrait measuring width (729). */
export const ROW_COLS = [
  { label: "Student", width: 172, cls: "nm" },
  { label: "Card number", width: 116, cls: "card" },
  { label: "Phone", width: 92 },
  { label: "Course", width: 229 },
  { label: "Teacher", width: 120 },
];
export const COURSE_COLS = [
  { label: "Course", width: 449, cls: "nm" },
  { label: "Teacher", width: 200 },
  { label: "Not paid", width: 80, num: true },
];

export function notPaidSegments(report: NotPaidReport, subtitle: string, meta: PrintMeta): PrintBlock[][] {
  const blocks: PrintBlock[] = [
    bandBlock("Not paid", subtitle),
    kpiBlock([{ label: "Not paid", value: report.total }, { label: "Courses", value: report.perCourse.length }]),
    noteBlock("note", `By billing month: a fee for ${report.label} counts however late it was taken. Free students owe nothing and are not listed.`, meta),
  ];
  if (report.total === 0) return [[...blocks, emptyBlock("empty", `Nobody owes ${report.label} for this selection.`)]];
  blocks.push(
    tableBlock({
      id: "rows",
      title: "Students",
      columns: ROW_COLS,
      rows: report.rows.map((r) => [r.student, r.cardNumber ?? "—", r.phone ?? "—", r.course, r.teacher]),
    }),
    tableBlock({
      id: "courses",
      title: "Non-payers per course",
      columns: COURSE_COLS,
      rows: report.perCourse.map((c) => [c.course, c.teacher, c.count]),
    }),
  );
  return [blocks];
}

export const notPaidFooter = (label: string) => `Xenon Institute · Not paid · ${label}`;
