import { formatCents, formatMoney } from "@/lib/cents";
import { signed, type ReportAdjustment, type summarizeAdjustments } from "@/lib/salary-adjustment-report";

import { bandBlock, emptyBlock, kpiBlock, noteBlock, tableBlock, type PrintBlock, type PrintMeta } from "../../_ui/blocks";

export type AdjustmentReport = ReturnType<typeof summarizeAdjustments<ReportAdjustment>>;

/** Column widths add up to the portrait measuring width (729). */
export const ITEM_COLS = [
  { label: "What", width: 285, cls: "nm" },
  { label: "Kind", width: 120 },
  { label: "Total", width: 108, num: true },
  { label: "People", width: 108, num: true },
  { label: "Xenon", width: 108, num: true },
];
export const SPLIT_COLS = [
  { label: "What", width: 300 },
  { label: "Name", width: 231, cls: "nm" },
  { label: "Role", width: 90 },
  { label: "Amount", width: 108, num: true },
];
export const PEOPLE_COLS = [
  { label: "Name", width: 303, cls: "nm" },
  { label: "Role", width: 90 },
  { label: "Taken", width: 112, num: true },
  { label: "Added", width: 112, num: true },
  { label: "Net", width: 112, num: true },
];

const ROLE = { teacher: "Teacher", staff: "Staff" } as const;

export function adjustmentSegments(report: AdjustmentReport, label: string, meta: PrintMeta): PrintBlock[][] {
  const t = report.totals;
  const left = report.cancelled > 0 ? ` ${report.cancelled} cancelled, not counted.` : "";
  const blocks: PrintBlock[] = [
    bandBlock("Salary adjustments", `Payroll month ${label}`),
    kpiBlock([
      { label: "People pay", value: formatCents(t.peoplePay) },
      { label: "People get", value: formatCents(t.peopleGet) },
      { label: "Xenon pays", value: formatCents(t.xenonPays) },
      { label: "Xenon keeps", value: formatCents(t.xenonKeeps) },
    ]),
    noteBlock("note", `A minus is taken from that person\u2019s pay; a plus is added to it.${left}`, meta),
  ];
  if (report.items.length === 0) return [[...blocks, emptyBlock("empty", `No salary adjustments in ${label}.`)]];
  blocks.push(
    tableBlock({
      id: "items",
      title: "What was divided",
      columns: ITEM_COLS,
      rows: report.items.map((i) => [
        <>{i.title}<br /><small>{i.source}</small></>,
        i.kind === "SHARED_EXPENSE" ? "Shared expense" : "Bonus",
        formatMoney(i.total),
        formatMoney(i.shared),
        formatMoney(i.institute),
      ]),
    }),
    tableBlock({
      id: "split",
      title: "Who got which part",
      columns: SPLIT_COLS,
      rows: report.items.flatMap((i) => i.people.map((p) => [i.title, p.name, ROLE[p.kind], `${i.kind === "SHARED_EXPENSE" ? "-" : "+"}${formatMoney(p.amount)}`])),
    }),
    tableBlock({
      id: "people",
      title: "Each person this month",
      columns: PEOPLE_COLS,
      rows: report.people.map((p) => [p.name, ROLE[p.kind], formatCents(p.taken), formatCents(p.added), signed(p.net, formatCents)]),
    }),
  );
  return [blocks];
}

export const adjustmentFooter = (label: string) => `Xenon Institute \u00b7 Salary adjustments \u00b7 ${label}`;
