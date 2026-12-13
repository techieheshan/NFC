import type { TimetableReport } from "@/lib/report-timetable";

import { bandBlock, emptyBlock, noteBlock, tableBlock, type PrintBlock, type PrintMeta } from "../../_ui/blocks";
import { weekLabel } from "../week-label";

/** Hall × day on a landscape sheet: the columns add up to the landscape measuring width (1059). */
export const HALL_COL = 101.4;
export const DAY_COL = 136.8;

export function timetableSegments(report: TimetableReport, subtitle: string, meta: PrintMeta): PrintBlock[][] {
  const rows = [...report.rows, ...(report.unassigned ? [report.unassigned] : [])];
  const blocks: PrintBlock[] = [
    bandBlock("Timetable by hall", `${weekLabel(report.from, report.to)} · ${report.total} ${report.total === 1 ? "class" : "classes"}`),
    noteBlock("note", `${subtitle}.`, meta),
  ];
  if (rows.length === 0) blocks.push(emptyBlock("empty", "No classes this week."));
  else
    blocks.push(
      tableBlock({
        id: "grid",
        title: "Hall by day",
        columns: [
          { label: "Hall", width: HALL_COL, cls: "nm" },
          ...report.days.map((d) => ({ label: `${d.label.slice(0, 3)} ${d.date.slice(8)}`, width: DAY_COL })),
        ],
        rows: rows.map((r) => [
          r.hall?.name ?? "No hall",
          ...r.cells.map((list) =>
            list.length === 0
              ? "—"
              : list.map((c) => (
                  <div key={c.key} className="sl-slot">
                    <b className="tt">{c.startTime}-{c.endTime}</b> <span className="cn">{c.course}</span> ({c.teacher})
                  </div>
                )),
          ),
        ]),
      }),
    );
  return [blocks];
}

export const timetableFooter = (from: string, to: string) => `Xenon Institute · Timetable · ${weekLabel(from, to)}`;
