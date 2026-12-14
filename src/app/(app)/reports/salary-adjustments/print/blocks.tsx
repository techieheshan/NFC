import { formatCents } from "@/lib/cents";
import { adjustmentStory, type ReportAdjustment, type summarizeAdjustments } from "@/lib/salary-adjustment-report";

import { bandBlock, emptyBlock, noteBlock, tableBlock, type PrintBlock, type PrintMeta } from "../../_ui/blocks";

export type AdjustmentReport = ReturnType<typeof summarizeAdjustments<ReportAdjustment>>;

/** Column widths add up to the portrait measuring width (729). */
export const STORY_COLS = [
  { label: "Who", width: 549, cls: "nm" },
  { label: "Amount", width: 180, num: true },
];
export const PEOPLE_COLS = [
  { label: "Name", width: 369, cls: "nm" },
  { label: "Paid for costs", width: 180, num: true },
  { label: "Got as bonus", width: 180, num: true },
];

export function adjustmentSegments(report: AdjustmentReport, label: string, meta: PrintMeta): PrintBlock[][] {
  const blocks: PrintBlock[] = [
    bandBlock("Salary adjustments", `What happened to the money, ${label}`),
    noteBlock("note", "A cost is something Xenon bought and shared. A bonus is money Xenon received and shared.", meta),
  ];
  if (report.items.length === 0) return [[...blocks, emptyBlock("empty", `No salary adjustments in ${label}.`)]];
  for (const item of report.items) {
    const s = adjustmentStory(item);
    blocks.push(
      tableBlock({
        id: `item-${item.id}`,
        title: `${s.kind}: ${s.title}`,
        columns: STORY_COLS,
        rows: s.lines.map((l) => [l.label, formatCents(l.cents)]),
        foot: [s.totalLabel, formatCents(s.total)],
      }),
    );
  }
  blocks.push(
    tableBlock({
      id: "people",
      title: "Each person this month",
      columns: PEOPLE_COLS,
      rows: report.people.map((p) => [p.name, formatCents(p.paid), formatCents(p.got)]),
    }),
  );
  return [blocks];
}

export const adjustmentFooter = (label: string) => `Xenon Institute \u00b7 Salary adjustments \u00b7 ${label}`;
